from pathlib import Path

p = Path("e:/LifeOS/apps/web/src/components/AuthForm.tsx")
t = p.read_text(encoding="utf-8")
open_tag = "<" + "motion.div"
close_tag = "</" + "motion.div" + ">"
t = t.replace(open_tag, "<div")
t = t.replace(close_tag, "</" + "div" + ">")
p.write_text(t, encoding="utf-8")
print("done", "remaining motion:", t.count("motion"))
