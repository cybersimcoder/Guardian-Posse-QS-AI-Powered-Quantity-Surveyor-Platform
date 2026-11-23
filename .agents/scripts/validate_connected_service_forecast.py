"""Recalculate scenario copies and independently validate the additive forecast."""
from pathlib import Path
import json
import subprocess
import openpyxl
import pymupdf

ROOT=Path("generated-artifacts/gp-connected-forecast")
NAME="Guardian_Posse_Connected_December_Forecast.xlsx"

def recalc(path,out):
    out.mkdir(parents=True,exist_ok=True)
    result=subprocess.run(["libreoffice","-env:UserInstallation=file:///tmp/gp-financial-validation",
        "--headless","--convert-to","xlsx","--outdir",str(out),str(path)],capture_output=True,text=True,timeout=120)
    assert result.returncode==0, result.stderr
    return openpyxl.load_workbook(out/path.name,data_only=True)

results=[]
for scenario in (1,2,3):
    for enterprise in (0,1):
        w=openpyxl.load_workbook(ROOT/NAME)
        w["Connected Inputs"]["B2"]=scenario
        w["Connected Inputs"]["B16"]=enterprise
        f=ROOT/"scenario-tests"/f"scenario-{scenario}-enterprise-{enterprise}.xlsx"
        f.parent.mkdir(parents=True,exist_ok=True);w.save(f)
        v=recalc(f,f.parent/"recalculated")
        errors=[(s.title,c.coordinate,c.value) for s in v for row in s for c in row if c.data_type=="e"]
        assert not errors, errors
        a=v["Adoption"];s=v["Connected Inputs"];m=v["Connected Monthly"];p=v["Connected P&L"]
        newrev=cost=0
        owner_over=[]
        cash=[]
        for r in range(2,15):
            fraction=a.cell(r,2).value
            hn=a.cell(r,3+scenario-1).value;bn=a.cell(r,6+scenario-1).value
            ha=sum(a.cell(j,3+scenario-1).value for j in range(2,r+1))
            ba=sum(a.cell(j,6+scenario-1).value for j in range(2,r+1))
            rev=hn*299+bn*1500+(ha*69+ba*249)*fraction
            hours=hn*3+bn*8+(ha*.75+ba*2.5)*fraction
            expense=hours*60+(ha*3+ba*20)*fraction+rev*.05
            assert abs(rev-m.cell(r,4).value)<1e-6
            assert abs(expense-m.cell(r,9).value)<1e-6
            assert abs(hours-m.cell(r,5).value)<1e-6
            newrev+=rev;cost+=expense
            over=m.cell(r,13).value>m.cell(r,14).value
            assert (m.cell(r,15).value=="OVER CAPACITY")==over
            if over:owner_over.append(a.cell(r,1).value)
            net=p.cell(13,r).value-sum(p.cell(j,r).value for j in range(14,18))
            assert abs(net-p.cell(18,r).value)<1e-6
            cash.append(net)
            assert abs(sum(cash)-p.cell(19,r).value)<1e-6
        assert abs(p["O5"].value-(182481.6+newrev))<1e-6
        assert abs(p["O10"].value-(60867.930625+newrev-cost-enterprise*25000))<1e-6
        assert abs(p["O22"].value-max(0,-min(sum(cash[:j]) for j in range(1,14))))<1e-6
        assert abs(p["O5"].value-p["O13"].value-p["O20"].value+p["O21"].value)<1e-6
        if scenario==2:assert not owner_over
        if scenario==3:assert owner_over, "Stress case should expose scarce owner hours"
        results.append({"scenario":scenario,"enterprise":enterprise,"new_revenue":newrev,"new_cogs":cost,
          "combined_profit":p["O10"].value,"funding":p["O22"].value,"owner_over_capacity":owner_over})

# Original PDFs share the same six-page narrative; the companion adds the guide.
older=pymupdf.open("generated-artifacts/gp-calendar-forecast/Guardian_Posse_December_Service_Calendar.pdf")
newer=pymupdf.open("generated-artifacts/gp-excel-companion/Guardian_Posse_December_Service_Calendar.pdf")
pdf_same=[older[i].get_text()==newer[i].get_text() for i in range(len(older))]
assert all(pdf_same)
renders=ROOT/"previews";renders.mkdir(exist_ok=True)
for path in ROOT.glob("*.pdf"):
    d=pymupdf.open(path)
    for i,page in enumerate(d):
        # Text must remain within the page; footer has its own strip.
        for block in page.get_text("blocks"):
            assert block[0]>=0 and block[1]>=0 and block[2]<=page.rect.width+.5 and block[3]<=page.rect.height+.5,(path,i,block)
        page.get_pixmap(matrix=pymupdf.Matrix(1,1)).save(renders/f"{path.stem}-{i+1}.png")
results.append({"retained_pdf_common_pages_identical":pdf_same})
(ROOT/"scenario-validation.json").write_text(json.dumps(results,indent=2))
print(json.dumps(results,indent=2))
