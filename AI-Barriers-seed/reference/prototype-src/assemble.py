import base64, re
b64=lambda p: base64.b64encode(open(p,'rb').read()).decode()
old=open('../v5/app.tpl.js',encoding='utf-8').read().split('\n')
v3=open('../t/app_v3.js',encoding='utf-8').read()
content=v3[v3.index('const BKEYS'):v3.index('const SW = [')]
domains=v3[v3.index('const DOMAINS = ['):]; domains=domains[:domains.index('/* ')] if '/* ' in domains[:60000] else domains
# same DOMAINS slice rule as v5 assemble
import importlib.util,io
src5=open('../v5/assemble.py',encoding='utf-8').read()
def lines(a,b): return '\n'.join(old[a-1:b])
def find(s, start=0):
    for i,l in enumerate(old):
        if i>=start and l.startswith(s): return i+1
    raise Exception(s)
helpers=lines(find('const $ ='), find('const sv ='))
patch=lines(find('SYS.connectivity'), find('DOMAINS.forEach'))
a0=find('async function build'); a1=find('/* ---------- solo run')-2
oldA=lines(a0,a1)
b0=find('async function pick'); b1=find('async function tally')-1
oldB=lines(b0,b1)
assert 'return tally();' in oldB and 'function verdict' in oldA
for x,y in [('''return k === "y" ? { held: true, line: TYPICAL[s.hurdle] }''','''return k === "y" ? { held: true, line: "From what you've said, that would hold this idea up here too." }''')]:
    assert oldA.count(x)==1,x; oldA=oldA.replace(x,y)
for x,y in [('''caption("How it goes today", S.domain.scene, [], "The company is made up. Here's how the process runs there today.");''','''caption("How it goes today", "Here's how it runs today.", [], S.domain.scene + " This is a typical company, staged.");'''),
 ('''$("aside").replaceChildren(el("ul", { class: "rows" }, S.steps.map((s, i) => el("li", {}, el("b", { text: (i + 1) + ". " + s.name }), el("span", { text: s.now || "" })))));''','''$("stations").classList.add("today"); put();'''),
 ('''$("aside").replaceChildren(el("ul", { class: "rows" }, S.steps.map((s, i) => el("li", {}, el("b", { text: (i + 1) + ". " + s.name }), el("span", { class: "q", text: s.assumed ? "Assumed" : "" })))));''','''put();'''),
 ('''caption(seatOf(s), v.line, [{ t: "Held by " + BAR[s.hurdle].toLowerCase(), c: "b" }], echo);''','''showVerdict(s, v, echo);'''),
 ('''caption(seatOf(s), v.line, [{ t: "Live. You already built this one.", c: "g" }], echo);''','''showVerdict(s, v, echo);'''),
 ('mark(i, "held", "Held")','mark(i, "held", "Held up by " + BAR[s.hurdle].toLowerCase())'),
 ('$("stations").classList.remove("list");','$("stations").classList.remove("list", "today");'),
 ('"Typical answer: " + s.answer','"You picked: " + s.answer')]:
    assert oldB.count(x)==1,x; oldB=oldB.replace(x,y)
js=open('app.tpl.js',encoding='utf-8').read()
domains=v3[v3.index('const DOMAINS = ['):v3.index('/* ---------- state and capabilities')].rstrip()
for k,v in {'/*@HELPERS@*/':helpers,'/*@CONTENT@*/':content.rstrip(),'/*@DOMAINS@*/':domains,'/*@PATCH@*/':patch,'/*@OLD_A@*/':oldA,'/*@OLD_B@*/':oldB}.items():
    assert js.count(k)==1,k; js=js.replace(k,v)
F='../fonts/package/files/aileron-latin-%s-normal.woff2'
head=open('head.html',encoding='utf-8').read()
for k,p in {'@F300@':F%300,'@F400@':F%400,'@F600@':F%600,'@F800@':F%800,'@BG@':'../bg/mobius-dark.jpg','@BOOK@':'../bg/book.webp','@MODEL@':'../bg/model.webp','@LOGO@':'../artifact-files/683e3653-fbd5-4982-9277-393e32c4aeb6/project/assets/hyperadaptive-logo-mobius-reverse.png'}.items():
    assert head.count(k)==1,k; head=head.replace(k,b64(p))
def bar(t):
    for x,y in [('headwinds','barriers'),('Headwinds','Barriers'),('headwind','barrier'),('Headwind','Barrier')]: t=t.replace(x,y)
    return t
out=bar(head)+'\n<script>\n'+bar(js)+'</script>\n'
open('../roi-run.html','w',encoding='utf-8').write(out); print(len(out))
