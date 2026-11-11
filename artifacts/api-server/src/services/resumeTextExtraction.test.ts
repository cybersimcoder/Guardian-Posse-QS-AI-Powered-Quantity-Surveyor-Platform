import { describe,it,expect } from "vitest";
import PDFDocument from "pdfkit";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp,writeFile,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractPdfResumeText } from "./resumeTextExtraction.js";

const run=promisify(execFile);
const resume="Jordan Example\nEmail: jordan@example.test\nCivil Engineer\nTen years of experience managing construction projects, budgets, procurement and scheduling.\nSkills: engineering, project management, construction, safety and quality assurance.";
function pdf(draw:(doc:PDFKit.PDFDocument)=>void):Promise<Buffer> {
  return new Promise((resolve,reject)=>{
    const doc=new PDFDocument({size:"LETTER",margin:45});
    const chunks:Buffer[]=[];
    doc.on("data",c=>chunks.push(c));doc.on("error",reject);doc.on("end",()=>resolve(Buffer.concat(chunks)));
    draw(doc);doc.end();
  });
}
describe("real resume PDF extraction",()=>{
  it("extracts a text PDF without claiming it is scanned",async()=>{
    const bytes=await pdf(doc=>doc.fontSize(16).text(resume));
    expect(await extractPdfResumeText(bytes)).toContain("jordan@example.test");
  });
  it("reads an image-only resume using actual local OCR",async()=>{
    const dir=await mkdtemp(join(tmpdir(),"talent-ocr-test-"));
    try {
      const path=join(dir,"typed.pdf");
      await writeFile(path,await pdf(doc=>doc.fontSize(16).text(resume)));
      await run("pdftoppm",["-singlefile","-r","150","-png",path,join(dir,"scan")],{timeout:15_000});
      const image=await readFile(join(dir,"scan.png"));
      const scanned=await pdf(doc=>doc.image(image,0,0,{width:612,height:792}));
      const extracted=await extractPdfResumeText(scanned);
      expect(extracted).toContain("Jordan Example");
      expect(extracted).toContain("jordan@example.test");
      expect(extracted.toLowerCase()).toContain("project");
    } finally {await rm(dir,{recursive:true,force:true});}
  },120_000);
  it("rejects malformed PDF bytes instead of a false scanned diagnosis",async()=>{
    await expect(extractPdfResumeText(Buffer.from("not a PDF"))).rejects.toThrow("Invalid PDF");
  });
  it("rejects oversized files before parsing or rendering",async()=>{
    const bytes=Buffer.alloc(20*1024*1024+1);bytes.write("%PDF-1.4");
    await expect(extractPdfResumeText(bytes)).rejects.toThrow("20 MB");
  });
  it("does not silently truncate a longer scanned document",async()=>{
    const bytes=await pdf(doc=>{for(let i=1;i<7;i++)doc.addPage();});
    await expect(extractPdfResumeText(bytes)).rejects.toThrow("1–6 pages");
  });
});
