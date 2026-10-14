import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run=promisify(execFile);
const require=createRequire(import.meta.url);
let activeOcr=0;
const MIN_RESUME_TEXT=80;
export async function extractPdfResumeText(buffer:Buffer):Promise<string> {
  if (!buffer.subarray(0,1024).includes(Buffer.from("%PDF-"))) throw new Error("Invalid PDF file.");
  if (buffer.length > 20*1024*1024) throw new Error("PDF is larger than the 20 MB limit.");
  let text="";
  try {
    // The package root runs a test-file read in some ESM/compiled contexts.
    const parse=require("pdf-parse/lib/pdf-parse.js") as (bytes:Buffer)=>Promise<{text:string}>;
    text=(await parse(buffer)).text?.trim() ?? "";
  } catch { /* Poppler below also handles PDFs unsupported by the older parser. */ }
  if (text.length >= MIN_RESUME_TEXT) return text;
  let dir:string|undefined;
  try {
    dir=await mkdtemp(join(tmpdir(),"talent-resume-"));
    const input=join(dir,"resume.pdf");
    await writeFile(input,buffer,{mode:0o600});
    if (text.length < MIN_RESUME_TEXT) {
      const extracted=await run("pdftotext",["-layout",input,"-"],{timeout:20_000,maxBuffer:2*1024*1024});
      if (extracted.stdout.trim().length > text.length) text=extracted.stdout.trim();
    }
    if (text.length >= MIN_RESUME_TEXT) return text;
    const info=await run("pdfinfo",[input],{timeout:10_000,maxBuffer:100_000});
    const pages=Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1]);
    if (!Number.isInteger(pages) || pages < 1 || pages > 6) throw new Error("Scanned resumes must contain 1–6 pages. Split longer scans before uploading.");
    if (activeOcr >= 2) throw new Error("Resume OCR is busy. Please retry shortly.");
    activeOcr++;
    try {
      const deadline=Date.now()+90_000;
      const parts:string[]=[];
      for (let page=1;page<=pages;page++) {
        const image=join(dir,"page");
        const remaining=()=>Math.max(1,deadline-Date.now());
        if (remaining()===1) throw new Error("Resume OCR timed out. Try a clearer scan or a text-based PDF.");
        await run("pdftoppm",["-f",String(page),"-l",String(page),"-r","150","-scale-to","2200","-singlefile","-png",input,image],
          {timeout:Math.min(20_000,remaining()),maxBuffer:100_000});
        const result=await run("tesseract",[`${image}.png`,"stdout","-l","eng","--psm","3"],
          {timeout:Math.min(30_000,remaining()),maxBuffer:1024*1024,env:{...process.env,OMP_THREAD_LIMIT:"1"}});
        parts.push(result.stdout.trim());
      }
      // OCR often inserts a visual space next to @ or a domain dot. Repair
      // only same-line email punctuation; never join words across lines.
      text=parts.join("\n\n").trim().replace(
        /\b([A-Za-z0-9._%+-]+)[ \t]*@[ \t]*([A-Za-z0-9-]+)[ \t]*\.[ \t]*([A-Za-z0-9.-]+)/g,
        "$1@$2.$3",
      );
    } finally { activeOcr--; }
    if (text.length < MIN_RESUME_TEXT) throw new Error("No readable resume text was found after OCR. Upload a clearer scan or a text-based PDF/DOCX.");
    return text;
  } catch(error:any) {
    if (error?.code==="ENOENT") throw new Error("PDF extraction/OCR tools are unavailable on this server. Upload a text-based PDF, DOCX or TXT.");
    throw error;
  } finally {
    if (dir) await rm(dir,{recursive:true,force:true});
  }
}
