"""
arXiv-to-Prompt: download a paper's LaTeX source, flatten all \input/\include
directives into a single document, and optionally strip comments/appendix/macros.
Re-implements https://github.com/takashiishida/arxiv-to-prompt in Python (server-side).
"""
import gzip
import io
import re
import tarfile
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

# ── Regex patterns ──────────────────────────────────────────────────────────

_ARXIV_URL_RE = re.compile(
    r'arxiv\.org/(?:abs|pdf)/(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?'
)
_ARXIV_ID_RE  = re.compile(r'^(\d{4}\.\d{4,5})(?:v\d+)?$')
_INCLUDE_RE   = re.compile(r'\\(?:input|include|InputIfFileExists)\s*\{([^}]+)\}')
_DOCCLASS_RE  = re.compile(r'\\(?:documentclass|documentstyle)\s*')
_MACRO_RE     = [
    # \newcommand{\name}[N]{body}
    re.compile(r'\\(?:newcommand|renewcommand|providecommand)\*?\{\\(\w+)\}\[(\d+)\]\{((?:[^{}]|\{[^{}]*\})*)\}'),
    # \newcommand{\name}{body}
    re.compile(r'\\(?:newcommand|renewcommand|providecommand)\*?\{\\(\w+)\}\{((?:[^{}]|\{[^{}]*\})*)\}'),
    # \DeclareMathOperator{\name}{body}
    re.compile(r'\\DeclareMathOperator\{\\(\w+)\}\{([^}]*)\}'),
]

# ── Request / Response models ────────────────────────────────────────────────

class ArxivRequest(BaseModel):
    arxiv_input:     str
    remove_comments: bool = True
    remove_appendix: bool = True
    expand_macros:   bool = False
    abstract_only:   bool = False


# ── Core helpers ─────────────────────────────────────────────────────────────

def _extract_id(raw: str) -> Optional[str]:
    """Return the bare arXiv ID (e.g. '2303.08774') or None."""
    m = _ARXIV_URL_RE.search(raw)
    if m:
        return m.group(1)
    m = _ARXIV_ID_RE.match(raw.strip())
    if m:
        return m.group(1)
    return None


async def _download(arxiv_id: str) -> bytes:
    url = f"https://arxiv.org/e-print/{arxiv_id}"
    async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
        r = await client.get(url, headers={"User-Agent": "arxiv-to-prompt/1.0 (research)"})
    if r.status_code == 404:
        raise HTTPException(404, f"arXiv paper '{arxiv_id}' not found — it may be PDF-only or the ID is wrong.")
    r.raise_for_status()
    return r.content


def _extract_files(raw: bytes) -> dict[str, str]:
    """Unpack tar.gz (or plain gz) into {filename: text_content}."""
    files: dict[str, str] = {}

    try:
        with tarfile.open(fileobj=io.BytesIO(raw)) as tf:
            for member in tf.getmembers():
                if ".." in member.name or member.issym() or member.islnk():
                    continue
                if not member.isfile():
                    continue
                fobj = tf.extractfile(member)
                if fobj is None:
                    continue
                data = fobj.read()
                for enc in ("utf-8", "latin-1", "ascii"):
                    try:
                        files[member.name] = data.decode(enc)
                        break
                    except (UnicodeDecodeError, ValueError):
                        continue
        return files
    except tarfile.TarError:
        pass

    # Fallback: single plain-gzip file
    try:
        text = gzip.decompress(raw).decode("utf-8", errors="replace")
        return {"main.tex": text}
    except Exception:
        raise HTTPException(422, "Could not unpack arXiv source archive (may be PDF-only).")


def _find_main(files: dict[str, str]) -> Optional[str]:
    """Identify the root .tex file (has \\documentclass)."""
    tex = {k: v for k, v in files.items() if k.endswith(".tex")}
    if not tex:
        return None

    for name in ("main.tex", "paper.tex", "index.tex"):
        if name in tex and _DOCCLASS_RE.search(tex[name]):
            return name

    # Longest file containing \documentclass is almost always the root
    candidates = [(k, v) for k, v in tex.items() if _DOCCLASS_RE.search(v)]
    if candidates:
        return max(candidates, key=lambda kv: len(kv[1]))[0]
    return None


def _resolve_path(ref: str, files: dict[str, str]) -> Optional[str]:
    """Try to match a \\input{ref} to an actual filename."""
    for candidate in (ref, ref + ".tex"):
        if candidate in files:
            return candidate
        for fname in files:
            if fname == candidate or fname.endswith("/" + candidate):
                return fname
    return None


def _flatten(files: dict[str, str], main: str, seen: set | None = None) -> str:
    """Recursively inline \\input / \\include files."""
    if seen is None:
        seen = set()
    seen.add(main)

    result: list[str] = []
    for line in files.get(main, "").splitlines(keepends=True):
        stripped = line.lstrip()
        if stripped.startswith("%"):
            result.append(line)
            continue
        m = _INCLUDE_RE.search(line)
        if m:
            # Skip if the \input is itself commented out
            pre = line[: m.start()]
            if "%" in pre.split("\\")[-1]:
                result.append(line)
                continue
            resolved = _resolve_path(m.group(1).strip(), files)
            if resolved and resolved not in seen:
                result.append(_flatten(files, resolved, seen))
                continue
        result.append(line)
    return "".join(result)


def _remove_comments(text: str) -> str:
    """Strip LaTeX % comments and \\iffalse...\\fi blocks."""
    text = re.sub(r"\\iffalse\b.*?\\fi\b", "", text, flags=re.DOTALL)
    out: list[str] = []
    for line in text.splitlines(keepends=True):
        if line.lstrip().startswith("%"):
            continue
        buf, i = [], 0
        while i < len(line):
            ch = line[i]
            if ch == "\\" and i + 1 < len(line):
                buf.append(ch)
                buf.append(line[i + 1])
                i += 2
                continue
            if ch == "%":
                if line.endswith("\n"):
                    buf.append("\n")
                break
            buf.append(ch)
            i += 1
        out.append("".join(buf))
    return "".join(out)


def _remove_appendix(text: str) -> str:
    idx = text.find(r"\appendix")
    return text[:idx] if idx != -1 else text


def _extract_abstract(text: str) -> str:
    m = re.search(r"\\begin\{abstract\}(.*?)\\end\{abstract\}", text, re.DOTALL)
    return m.group(1).strip() if m else ""


def _expand_macros(text: str) -> str:
    """Best-effort expansion of \\newcommand / \\renewcommand definitions."""
    macros: dict[str, tuple[int, str]] = {}
    for pat in _MACRO_RE:
        for m in pat.finditer(text):
            groups = m.groups()
            if len(groups) == 3:
                macros[groups[0]] = (int(groups[1]), groups[2])
            else:
                macros[groups[0]] = (0, groups[1])

    if not macros:
        return text

    for _ in range(10):
        changed = False
        for name, (argc, body) in macros.items():
            if argc == 0:
                new = text.replace(f"\\{name}", body)
            else:
                args_pat = r"".join([r"\{([^{}]*)\}"] * argc)
                full_pat = re.compile(r"\\" + re.escape(name) + args_pat)
                def _sub(mo, b=body, n=argc):
                    r = b
                    for i in range(n):
                        r = r.replace(f"#{i+1}", mo.group(i + 1))
                    return r
                new = full_pat.sub(_sub, text)
            if new != text:
                text, changed = new, True
        if not changed:
            break
    return text


# ── Route ────────────────────────────────────────────────────────────────────

@router.post("/arxiv-to-prompt")
async def arxiv_to_prompt(req: ArxivRequest):
    arxiv_id = _extract_id(req.arxiv_input)
    if not arxiv_id:
        raise HTTPException(400, f"Cannot parse arXiv ID from: '{req.arxiv_input}'. "
                                  "Use a URL (https://arxiv.org/abs/2303.08774) or bare ID (2303.08774).")

    raw   = await _download(arxiv_id)
    files = _extract_files(raw)
    main  = _find_main(files)
    if not main:
        raise HTTPException(422, f"No \\documentclass found among {len(files)} extracted files. "
                                  "This paper may be PDF-only.")

    latex = _flatten(files, main)

    if req.abstract_only:
        abstract = _extract_abstract(latex)
        if not abstract:
            raise HTTPException(422, "Could not locate \\begin{abstract}...\\end{abstract}.")
        return {
            "arxiv_id":      arxiv_id,
            "mode":          "abstract",
            "content":       abstract,
            "char_count":    len(abstract),
            "token_estimate": len(abstract) // 4,
            "files_found":   len(files),
            "main_file":     main,
        }

    if req.remove_appendix:
        latex = _remove_appendix(latex)
    if req.remove_comments:
        latex = _remove_comments(latex)
    if req.expand_macros:
        latex = _expand_macros(latex)

    # Collapse excessive blank lines
    latex = re.sub(r"\n{3,}", "\n\n", latex)

    return {
        "arxiv_id":      arxiv_id,
        "mode":          "full",
        "content":       latex,
        "char_count":    len(latex),
        "token_estimate": len(latex) // 4,
        "files_found":   len(files),
        "main_file":     main,
    }
