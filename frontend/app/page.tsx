"use client";

import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Download, Pencil, BookOpen, LockKeyhole, Sparkles } from "lucide-react";
import { advance, begin, cancelEdit, chapters, edit } from "./book.mjs";
import type { Book } from "./book.mjs";
import Home from "./home";
import Sketchbook from "./sketchbook";

type Screen = "cover" | "book" | "result" | "checkout";
type Pack = "image" | "complete";
type Artwork = {url: string; id: string; version: number; story: string};
type Journey = {book: Book; screen: Screen; images: Artwork[]; selected: number; paid: Pack | null; pack: Pack};
const api = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");
const studies = ["Lunar steps", "An open hand", "In full bloom"];
const storage = "museen:sketchbook:v1";
const blank = (): Journey => ({book: begin(), screen: "cover", images: [], selected: 0, paid: null, pack:"image"});
function restore(): Journey {
  try {
    const data = JSON.parse(sessionStorage.getItem(storage) || "null");
    if (data?.book?.answers && chapters[data.book.index] && Array.isArray(data.images) &&
        ["cover","book","result","checkout"].includes(data.screen) &&
        (!["result","checkout"].includes(data.screen) || data.images[data.selected]?.url)) return data;
  } catch { /* Storage may be disabled. */ }
  return blank();
}
const subscribe = () => () => {};
export default function Page() {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return <Studio key={String(mounted)} hydrated={mounted}/>;
}

function Studio({hydrated}: {hydrated:boolean}) {
  const [j,setJ] = useState<Journey>(() => hydrated ? restore() : blank());
  const {book,screen,images,selected,paid} = j;
  const q = chapters[book.index], artwork = images[selected];
  const [draft,setDraft] = useState(book.answers[q.id]);
  const pack = j.pack || "image";
  const setPack = (pack:Pack) => setJ(prev=>({...prev,pack}));
  const [revision,setRevision] = useState("");
  const [busy,setBusy] = useState<"generate"|"revise"|null>(null);
  const lock = useRef(false);
  const [error,setError] = useState("");
  const [reverse,setReverse] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const previousView = useRef({ screen, book, busy });
  useEffect(() => {
    if (hydrated) try {sessionStorage.setItem(storage, JSON.stringify(j));} catch { /* Private browsing. */ }
  }, [j,hydrated]);
  useLayoutEffect(() => {
    const previous = previousView.current;
    if (previous.screen === screen && previous.book === book && previous.busy === busy) return;
    previousView.current = { screen, book, busy };
    if (previous.screen === "book" && screen === "cover") {
      document.getElementById("museum")?.scrollIntoView({block:"end"});
      return;
    }
    title.current?.focus({preventScroll:true});
    if (screen === "book" && !busy) {
      document.getElementById("make-unique")?.scrollIntoView({behavior:"instant"});
    } else {
      window.scrollTo({top:0,behavior:"instant"});
    }
  }, [screen, book, busy]);
  const openBook = useCallback(() => setJ(prev => ({...prev, screen:"book"})), []);
  const patch = (fields:Partial<Journey>) => setJ(prev => ({...prev,...fields}));
  function navigate(next: Screen) { if (!lock.current) {setError(""); patch({screen:next});} }
  function setPage(next:Book, backward=false) {
    setReverse(backward); setDraft(next.answers[chapters[next.index].id]); setError(""); patch({book:next});
  }
  async function generate(revise=false) {
    if (lock.current || (revise ? !paid || !artwork || images.length!==1 || !revision.trim() :
      book.page!=="review" || chapters.some(c=>!book.answers[c.id].trim()))) return;
    lock.current=true; setBusy(revise?"revise":"generate"); setError("");
    try {
      const res = await fetch(api + (revise?"/api/revise":"/api/generate"),{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(revise?{answers:book.answers,generation_id:artwork.id,revision_note:revision.trim()}:{answers:book.answers,include_mockup:false})});
      if (!res.ok) throw Error("The studio could not finish your artwork. Your answers are still here. Please try again.");
      const data=await res.json();
      if (!data.flash_image_url || !data.generation_id) throw Error("No artwork was returned. Please try again.");
      const item:Artwork={id:data.generation_id,version:data.version,url:new URL(data.flash_image_url,api+"/").href,story:data.design_summary?.story || book.answers.narrative};
      patch({images:revise?[...images,item]:[item], selected:revise?images.length:0, screen:"result"});
      setRevision("");
    } catch(e) {setError(e instanceof Error ? e.message : "Unable to reach the studio.");}
    finally {lock.current=false;setBusy(null);}
  }
  async function download() {
    try {
      const res=await fetch(artwork.url); if(!res.ok) throw Error();
      const url=URL.createObjectURL(await res.blob()), link=document.createElement("a");
      link.href=url; link.download="MUSEEN-v"+artwork.version+".png"; link.click(); setTimeout(()=>URL.revokeObjectURL(url),2000);
    } catch {setError("Download failed. Please try again.");}
  }
  function viewDesign() { navigate("result"); }
  const buttonText = book.editing?"Save changes":book.index===2?"Review my answers":"Next page";
  if (!busy && (screen==="cover" || screen==="book")) {
    return <Home
      ready={hydrated}
      onViewDesign={viewDesign}
      onCheckout={()=>navigate("checkout")}
      answered={chapters.filter(c=>book.answers[c.id].trim()).length}
      artwork={artwork}
      paid={!!paid}
      edition={pack==="image"?"Image edition · A$2.90":"Complete edition · A$3.90"}
    >
      <Sketchbook book={book} open={screen==="book"} onOpen={openBook}>
        <aside className="verso"><p className="label">THE PERSONAL SKETCHBOOK</p><div className="plate"><Image src={"/study-"+(book.index+1)+".jpg"} alt={studies[book.index]+" ink study"} width={480} height={400}/></div><p className="quote">{book.index>0 && book.answers.narrative ? "“"+book.answers.narrative+"”" : "Notes in ink."}</p><span className="folio">MUSEEN &nbsp; / &nbsp; FIG. 0{book.index+1}</span></aside>
        <article key={book.page+book.index} className={"recto "+(reverse?"turnBack":book.index || book.editing || book.page==="review"?"turn":"")}>
          {book.page==="question"?<form onSubmit={e=>{e.preventDefault();setPage(advance(book,draft));}}>
            <p className="label">0{book.index+1} &nbsp; / &nbsp; {q.label}</p><h2 tabIndex={-1} ref={title}>{q.title}</h2><p>{q.hint}</p>
            <div className="choices">{q.choices.map(c=><button type="button" aria-pressed={draft===c} key={c} onClick={()=>setDraft(c)}>{c}</button>)}</div>
            <label className="field">{q.label}<textarea value={draft} maxLength={1800} placeholder={q.placeholder} onChange={e=>setDraft(e.target.value)}/></label>
            <div className="actions"><button type="button" className="textbtn" onClick={()=>book.editing?setPage(cancelEdit(book)):book.index?setPage({...book,index:book.index-1},true):navigate("cover")}><ArrowLeft size={16}/>{book.editing?"Cancel":"Back"}</button>
              <button className="solid" disabled={!draft.trim()}>{buttonText}<ArrowRight size={16}/></button></div></form>:
            <><p className="label">FINAL PROOF</p><h2 tabIndex={-1} ref={title}>Your story,<br/><em>in three answers.</em></h2>
              <dl className="proof">{chapters.map((c,i)=><div key={c.id}>
                <dt>0{i+1} / {c.label}
                  {!artwork && <button aria-label={"Edit "+c.label} title={"Edit "+c.label} onClick={()=>setPage(edit(book,i),true)}><Pencil size={16}/></button>}
                </dt>
                <dd>{book.answers[c.id]}</dd>
              </div>)}</dl>
              {error&&<p role="alert">{error}</p>}
              {artwork
                ? <button className="solid" onClick={viewDesign}>View my design <ArrowRight size={16}/></button>
                : <button className="solid" onClick={()=>generate()}>Confirm &amp; generate <Sparkles size={17}/></button>}
            </>}
        </article>
      </Sketchbook>
    </Home>;
  }

  return <main>
    <header className="mast"><button className="brand" disabled={!!busy} onClick={()=>navigate("cover")} aria-label="MUSEEN home"><i>m.</i> MUSEEN</button>
      <nav><button onClick={()=>navigate("cover")} disabled={!!busy}>Museum</button><button onClick={viewDesign} disabled={!!busy}>Make unique <ArrowUpRight size={14}/></button></nav>
    </header>
    {busy ? <section className="wait"><BookOpen size={35}/><p className="label">MUSEEN / IN THE STUDIO</p><h1 ref={title} tabIndex={-1}>{busy==="revise"?"Reworking your design.":"Drawing your story."}</h1><progress aria-label="Artwork generation in progress"/><p role="status">Your artwork is being generated. Keep this page open.</p></section> :
      <section className="desk"><div className="running"><span>MUSEEN / PERSONAL EDITION</span><span>{paid?"STUDIO":"PREVIEW"}</span></div>
      <div className="result"><figure className="art"><img src={artwork.url} alt={"Your tattoo, version "+artwork.version}/>{!paid&&<span className="stamp">MUSEEN / PREVIEW</span>}<figcaption>PLATE 0{artwork.version} &nbsp; · &nbsp; {book.answers.placement}</figcaption></figure>
      <article><p className="label">{screen==="checkout"?"DEMO CHECKOUT":paid?"YOUR CREATIVE STUDIO":"YOUR RESTRICTED PREVIEW"}</p><h1 ref={title} tabIndex={-1}>{screen==="checkout"?"Review your order.":paid?"Your ink.":"A first look."}</h1>
      {!paid && screen!=="checkout" ? <><p>Unlock this design and one refinement.</p><fieldset><legend>Choose your edition</legend>{(["image","complete"] as const).map(p=><label className="sku" key={p}><input type="radio" name="pack" checked={p===pack} onChange={()=>setPack(p)}/><span><strong>{p==="image"?"Image edition":"Complete edition"}</strong><small>{p==="image"?"Artwork + one refinement":"Artwork, refinement, story + photo try-on"}</small></span><b>A${p==="image"?"2.90":"3.90"}</b></label>)}</fieldset><button className="solid" onClick={()=>navigate("checkout")}><LockKeyhole size={16}/> Demo checkout</button></>
      : !paid ? <><p>{pack==="image"?"Image edition · A$2.90":"Complete edition · A$3.90"}</p><p>This is a simulated purchase. No charge or payment details.</p><div className="actions"><button className="textbtn" onClick={()=>navigate("result")}><ArrowLeft size={16}/>Back</button><button className="solid" onClick={()=>patch({paid:pack,screen:"result"})}>Simulate payment success <Check size={16}/></button></div></> :
      <><p className="receipt"><Check size={15}/> Demo payment successful · No charge</p>
        {images.length>1&&<div className="choices" aria-label="Artwork versions">{images.map((v,i)=><button aria-pressed={selected===i} key={v.version} onClick={()=>patch({selected:i})}>Version {v.version}</button>)}</div>}
        <button className="solid" onClick={download}><Download size={16}/>Download artwork</button>
        {images.length===1&&<form className="refine" onSubmit={e=>{e.preventDefault();generate(true);}}><label className="field">One included refinement<textarea placeholder="What would you like to change?" maxLength={1500} value={revision} onChange={e=>setRevision(e.target.value)}/></label><button className="textbtn" disabled={!revision.trim()}>Create version 2 <ArrowRight size={16}/></button></form>}
        {paid==="complete"&&<><details><summary>Your creative story</summary><p>{artwork.story}</p></details><TryOn key={artwork.url} url={artwork.url}/></>}
      </>}{error&&<p role="alert">{error}</p>}</article></div>
      <button className="textbtn restart" onClick={()=>{if(window.confirm("Start a new sketchbook? This will clear this session's design and demo purchase.")){setJ(blank());setDraft("");setRevision("");setError("");setPack("image");}}}>Start another sketchbook <ArrowUpRight size={15}/></button></section>}
    <footer><b>MUSEEN</b><span>The personal tattoo journal</span></footer>
  </main>;
}

function TryOn({url}:{url:string}) {
  const [photo,setPhoto]=useState(""), [size,setSize]=useState(30), [pos,setPos]=useState([50,50]);
  useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo);},[photo]);
  return <details><summary>Photo try-on</summary><p>Choose a photo for a local placement study. It is not uploaded or saved.</p>
    <input aria-label="Choose a placement photo" type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];setPhoto(f?URL.createObjectURL(f):"");}}/>
    {photo&&<><div className="tryon"><img src={photo} alt="Your placement photo"/><img className="transfer" src={url} alt="Tattoo placement" style={{width:size+"%",left:pos[0]+"%",top:pos[1]+"%"}}/></div>
    <label>Size <input type="range" min="10" max="70" value={size} onChange={e=>setSize(+e.target.value)}/></label>
    {["Horizontal position","Vertical position"].map((p,i)=><label key={p}>{p} <input type="range" min="0" max="100" value={pos[i]} onChange={e=>setPos(i?[pos[0],+e.target.value]:[+e.target.value,pos[1]])}/></label>)}</>}
  </details>;
}
