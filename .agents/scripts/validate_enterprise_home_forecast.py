"""Independent cash, inventory, scenario and source-preservation checks."""
import json
import hashlib
import subprocess
from pathlib import Path
import openpyxl
import fitz

ROOT=Path("generated-artifacts/gp-enterprise-home")
NAME="Guardian_Posse_Enterprise_Home_Forecast.xlsx"

def eq(a,b):
    assert abs(a-b)<1e-7,(a,b)

def check(w,devices,billing):
    errors=[(s.title,c.coordinate,c.value) for s in w for row in s for c in row if c.data_type=="e"]
    assert not errors,errors
    inputs=w["Enterprise Inputs"]
    def b(r):return inputs.cell(r,2).value
    p=w["Enterprise P&L"]
    eq(p["O10"].value,25000)
    eq(p["O23"].value,25000)
    eq(w["Unit Economics"]["B15"].value,500)
    eq(w["Unit Economics"]["B16"].value,42)
    eq(p["O13"].value,p["O14"].value+p["O15"].value+p["O3"].value-p["O7"].value)
    for case in range(1,4):
        h=w[f"Home {case}"]
        active=stock=cash=0
        for r in range(2,15):
            frac=h.cell(r,2).value
            new=w["Adoption"].cell(r,case+2).value
            closing=active*(1-b(31+case)*frac)+new
            months=(active+closing)/2*frac
            sold=new*devices
            nextnew=w["Adoption"].cell(r+1,case+2).value if r<14 else 0
            bought=max(0,sold+nextnew*devices-stock,b(40) if r==2 and devices else 0)
            stock+=bought-sold
            acquisition=(b(13)+b(17))*(1+b(18))+b(19)
            cogs=acquisition+b(14)+b(15)+b(16)
            hardware=sold*b(20)
            install=new*(b(22)+max(0,devices-1)*b(39))
            recurring=months*b(23)
            labor=(new*(b(24)+max(0,devices-1)*b(38))+months*(b(25)*b(34+case)+b(26)))*b(27)
            fees=(hardware+install+recurring)*b(29)+(new+months)*b(30)
            contribution=hardware+install+recurring-sold*cogs-labor-months*b(28)-fees
            fixed=(max(0,sum(b(i) for i in range(4,9))-b(9))-b(10))*frac
            ent=b(2)/12*frac
            implementation=b(11) if r==2 else 0
            profit=contribution-fixed-ent-implementation
            payment=(b(2) if r==2 else 0) if billing else ent
            net=profit+ent-payment+(sold-bought)*acquisition
            cash+=net
            for col,value in [(6,closing),(8,months),(9,sold),(10,bought),(11,stock),(12,bought*acquisition),(16,sold*cogs),(20,contribution),(24,profit),(25,payment),(26,net),(27,cash),(32,stock*acquisition)]:
                eq(h.cell(r,col).value,value)
            assert stock>=0
            active=closing
        eq(sum(h.cell(r,26).value for r in range(2,15)),sum(h.cell(r,24).value for r in range(2,15))-stock*acquisition)
    return {"devices":devices,"annual_upfront":billing,"profit":p["O13"].value,"ending_cash":p["O20"].value}

results=[]
base=openpyxl.load_workbook(ROOT/NAME)
for devices in (0,1,2):
    for billing in (0,1):
        for case in (1,2,3):
            w=openpyxl.load_workbook(ROOT/NAME)
            w["Enterprise Inputs"]["B21"]=devices
            w["Enterprise Inputs"]["B3"]=billing
            w["Enterprise Inputs"]["B31"]=case
            # Exercise insufficient funding path, not only positive balances.
            w["Enterprise Inputs"]["B12"]=1000
            folder=ROOT/"validation";folder.mkdir(exist_ok=True)
            f=folder/f"d{devices}-b{billing}-s{case}.xlsx";w.save(f)
            out=folder/"calc";out.mkdir(exist_ok=True)
            run=subprocess.run(["libreoffice","-env:UserInstallation=file:///tmp/gp-enterprise-test","--headless","--convert-to","xlsx","--outdir",str(out),str(f)],capture_output=True,text=True,timeout=120)
            assert run.returncode==0,run.stderr
            v=openpyxl.load_workbook(out/f.name,data_only=True)
            result=check(v,devices,billing);result["case"]=case;results.append(result)
            for r in range(2,5):assert isinstance(v["Ramp Sensitivity"].cell(r,9).value,(float,int))
check(openpyxl.load_workbook(ROOT/NAME,data_only=True),1,1)
manifest=json.loads((ROOT/"source-reconciliation.json").read_text())
for name,sha in manifest["hashes"].items():
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==sha
    copy=ROOT/"originals"/Path(name).parent.name/Path(name).name
    assert hashlib.sha256(copy.read_bytes()).hexdigest()==sha
source=openpyxl.load_workbook(manifest["source"])
for s in source:
    for row in s:
        for c in row:assert base[s.title][c.coordinate].value==c.value
old=openpyxl.load_workbook("generated-artifacts/gp-calendar-forecast/Guardian_Posse_December_Start_PnL.xlsx")
new=openpyxl.load_workbook("generated-artifacts/gp-excel-companion/Guardian_Posse_December_Start_PnL.xlsx")
for name in set(old.sheetnames)&set(new.sheetnames):
    for row in old[name]:
        for c in row:assert c.value==new[name][c.coordinate].value
with fitz.open("generated-artifacts/gp-excel-companion/Guardian_Posse_December_Service_Calendar.pdf") as original,fitz.open(ROOT/"Guardian_Posse_Enterprise_December_Calendar.pdf") as revised:
    assert len(revised)==len(original)+2
    for i in range(len(original)):assert original[i].get_text()==revised[i+2].get_text()
for f in [ROOT/"Enterprise_Home_Business_Case.pdf",ROOT/"Guardian_Posse_Enterprise_December_Calendar.pdf"]:
    with fitz.open(f) as d:
        for page in d:
            for block in page.get_text("blocks"):
                assert block[0]>=0 and block[1]>=0 and block[2]<=page.rect.width+.5 and block[3]<=page.rect.height+.5
(ROOT/"validation-results.json").write_text(json.dumps({"passed":True,"scenario_checks":results,"originals_unchanged":True,"pdf_bounds_and_baseline_pages":True},indent=2))
print("PASS: 18 device/billing/ramp scenarios, independent cash/inventory/COGS checks, negative runway, original sources and PDF bounds.")
