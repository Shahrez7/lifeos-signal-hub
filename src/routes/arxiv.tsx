import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Panel } from "@/components/ui/panel";
import { convertArxivToPrompt } from "@/lib/arxiv.functions";
import { ScrollText, Copy, Download, Loader2, Check, ChevronDown, ChevronUp } from "lucide-react";

export const Route = createFileRoute("/arxiv")({
  head: () => ({ meta: [{ title: "arXiv → Prompt — LifeOS Archive" }] }),
  component: ArxivPage,
});

function ArxivPage() {
  const convert = useServerFn(convertArxivToPrompt);

  const [input, setInput]               = useState("");
  const [removeComments, setRemoveComments] = useState(true);
  const [removeAppendix, setRemoveAppendix] = useState(true);
  const [expandMacros, setExpandMacros] = useState(false);
  const [abstractOnly, setAbstractOnly] = useState(false);
  const [copied, setCopied]             = useState(false);
  const [showOutput, setShowOutput]     = useState(true);
  const textareaRef                     = useRef<HTMLTextAreaElement>(null);

  const mut = useMutation({
    mutationFn: () =>
      convert({
        data: {
          arxivInput:     input.trim(),
          removeComments,
          removeAppendix,
          expandMacros,
          abstractOnly,
        },
      }),
  });

  function handleCopy() {
    if (!mut.data?.content) return;
    navigator.clipboard.writeText(mut.data.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function handleDownload() {
    if (!mut.data?.content) return;
    const id   = mut.data.arxiv_id;
    const blob = new Blob([mut.data.content], { type: "text/plain" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `arxiv-${id}-prompt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <div className="font-mono text-xs text-primary text-glow-cyan tracking-widest">// ARXIV_TO_PROMPT</div>
        <h1 className="font-display text-4xl mt-1">arXiv → Prompt</h1>
        <p className="font-mono text-sm text-muted-foreground mt-1">
          &gt; Paste an arXiv URL or ID — returns the flattened LaTeX source ready for LLM context
        </p>
      </div>

      <Panel>
        <div className="p-4 space-y-4">
          {/* Input row */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <ScrollText className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && input.trim()) mut.mutate(); }}
                placeholder="https://arxiv.org/abs/2303.08774  or  2303.08774"
                className="w-full bg-background border border-border pl-9 pr-3 py-2 font-mono text-sm focus:outline-none focus:border-primary focus:glow-cyan transition"
              />
            </div>
            <button
              onClick={() => mut.mutate()}
              disabled={!input.trim() || mut.isPending}
              className="flex items-center gap-2 px-5 py-2 border border-primary text-primary hover:bg-primary hover:text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed transition font-mono text-xs glow-cyan"
            >
              {mut.isPending ? <Loader2 className="size-4 animate-spin" /> : <ScrollText className="size-4" />}
              {mut.isPending ? "PROCESSING…" : "CONVERT"}
            </button>
          </div>

          {/* Options row */}
          <div className="flex flex-wrap gap-3 font-mono text-xs text-muted-foreground">
            <label className="flex items-center gap-2 cursor-pointer select-none hover:text-foreground transition">
              <input
                type="checkbox"
                checked={removeComments}
                onChange={(e) => setRemoveComments(e.target.checked)}
                className="accent-primary"
              />
              strip % comments
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none hover:text-foreground transition">
              <input
                type="checkbox"
                checked={removeAppendix}
                onChange={(e) => setRemoveAppendix(e.target.checked)}
                className="accent-primary"
              />
              remove appendix
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none hover:text-foreground transition">
              <input
                type="checkbox"
                checked={expandMacros}
                onChange={(e) => setExpandMacros(e.target.checked)}
                className="accent-primary"
              />
              expand macros
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none hover:text-foreground transition">
              <input
                type="checkbox"
                checked={abstractOnly}
                onChange={(e) => setAbstractOnly(e.target.checked)}
                className="accent-primary"
              />
              abstract only
            </label>
          </div>
        </div>
      </Panel>

      {/* Error */}
      {mut.isError && (
        <Panel>
          <div className="p-4 font-mono text-sm text-destructive space-y-1">
            <div className="font-bold">&gt; ERROR</div>
            <div className="text-muted-foreground">{(mut.error as Error).message}</div>
          </div>
        </Panel>
      )}

      {/* Result */}
      {mut.data && (
        <Panel>
          {/* Metadata bar */}
          <div className="flex items-center justify-between flex-wrap gap-3 p-3 border-b border-border font-mono text-xs">
            <div className="flex items-center gap-4 text-muted-foreground flex-wrap">
              <span>
                ID <span className="text-primary text-glow-cyan">{mut.data.arxiv_id}</span>
              </span>
              <span>
                MODE <span className={mut.data.mode === "abstract" ? "text-accent" : "text-foreground"}>
                  {mut.data.mode.toUpperCase()}
                </span>
              </span>
              <span>
                CHARS <span className="text-foreground">{mut.data.char_count.toLocaleString()}</span>
              </span>
              <span>
                ~TOKENS <span className="text-foreground">{mut.data.token_estimate.toLocaleString()}</span>
              </span>
              <span>
                FILES <span className="text-foreground">{mut.data.files_found}</span>
              </span>
              <span>
                ROOT <span className="text-foreground">{mut.data.main_file}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-border hover:border-primary hover:text-primary transition"
              >
                {copied ? <Check className="size-3 text-accent" /> : <Copy className="size-3" />}
                {copied ? "COPIED" : "COPY"}
              </button>
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-border hover:border-primary hover:text-primary transition"
              >
                <Download className="size-3" /> DOWNLOAD
              </button>
              <button
                onClick={() => setShowOutput((v) => !v)}
                className="flex items-center gap-1 px-2 py-1.5 border border-border hover:border-border/60 transition text-muted-foreground"
              >
                {showOutput ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
              </button>
            </div>
          </div>

          {/* LaTeX output */}
          {showOutput && (
            <div className="relative">
              <textarea
                ref={textareaRef}
                readOnly
                value={mut.data.content}
                rows={30}
                className="w-full bg-background p-4 font-mono text-xs text-foreground resize-y focus:outline-none leading-relaxed"
              />
            </div>
          )}
        </Panel>
      )}

      {/* Empty state */}
      {!mut.data && !mut.isError && !mut.isPending && (
        <div className="font-mono text-xs text-muted-foreground p-2 space-y-1">
          <div>&gt; Accepts: <span className="text-foreground">https://arxiv.org/abs/XXXX.XXXXX</span> · <span className="text-foreground">https://arxiv.org/pdf/XXXX.XXXXX</span> · <span className="text-foreground">XXXX.XXXXX</span></div>
          <div>&gt; Downloads the LaTeX source archive, flattens all \input/\include directives, and returns a clean single-document prompt.</div>
          <div>&gt; PDF-only papers (no LaTeX source) will return an error.</div>
        </div>
      )}
    </div>
  );
}
