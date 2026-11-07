"use strict";
const archive=require("./mac-hub-archive-review.cjs");
const inventory=require("./mac-hub-archive-consolidated-review.cjs");
const word=(t,v)=>t?.kind==="word"&&t.value.toUpperCase()===v;
const id=t=>t&&["word","identifier"].includes(t.kind);
const value=t=>t.kind==="identifier"?t.value:t.value.toLowerCase();
const sym=(t,v)=>t?.kind==="symbol"&&t.value===v;
function qualified(t,i){
  if(!id(t[i])||!sym(t[i+1],".")||!id(t[i+2]))return null;
  return {schema:value(t[i]),name:value(t[i+2]),next:i+3};
}
function stop(){throw Object.assign(Error("Archive catalog binding unsupported"),{code:"SCOPED_ARCHIVE_MAPPING_UNSUPPORTED"});}
function build(text){
  const targets=[],seen=new Set();let unresolved=0;
  const add=(kind,q,name,parent,s,ordinal)=>{
    if(!q||![q.schema,name,parent].every(v=>typeof v==="string"&&Buffer.byteLength(v)<=63&&!v.includes("\0"))){
      unresolved++;return;
    }
    const key=JSON.stringify([kind,q.schema,parent,name]);
    if(seen.has(key))return;
    seen.add(key);const row={ordinal:targets.length+1,kind,schema:q.schema,name,parent,
      statementOrdinal:ordinal,startLine:s.startLine,endLine:s.endLine};
    targets.push(row);
    if(targets.length>10000)stop();
    return row;
  };
  const parsed=archive.statements(text).statements;
  parsed.forEach((s,j)=>{
    const t=s.tokens,n=j+1,find=v=>t.findIndex(x=>word(x,v));
    if(word(t[0],"CREATE")&&(word(t[1],"TABLE")||word(t[1],"UNLOGGED")&&word(t[2],"TABLE"))){
      let at=word(t[1],"UNLOGGED")?3:2;
      if(word(t[at],"IF"))at+=3;
      const q=qualified(t,at);
      if(!q){unresolved++;return;}
      add("TABLE",q,q.name,"",s,n);
      const end=inventory.endParen(t,q.next);
      if(end<0){unresolved++;return;}
      for(let start=q.next+1;start<end;){
        const stop=inventory.expressionEnd(t,start),p=t.slice(start,stop);
        if(stop> end||!p.length){unresolved++;break;}
        const spans=inventory.expressionSpans(p);
        if(spans.spans.some(x=>["COLUMN_DEFAULT","GENERATED_COLUMN_EXPRESSION"].includes(x.kind))){
          if(id(p[0]))add("ATTRIBUTE",q,value(p[0]),q.name,s,n);else unresolved++;
        }
        for(let i=0;i<p.length;i++){
          if(word(p[i],"CONSTRAINT")&&id(p[i+1]))add("CONSTRAINT",q,value(p[i+1]),q.name,s,n);
          if(sym(p[i],"(")){const e=inventory.endParen(p,i);if(e<0){unresolved++;break;}i=e;}
        }
        start=stop+1;
      }
    }else if(word(t[0],"CREATE")&&word(t[1],"SEQUENCE")){
      const q=qualified(t,2);if(q)add("SEQUENCE",q,q.name,"",s,n);else unresolved++;
    }else if(word(t[0],"CREATE")&&word(t[1],"TYPE")){
      const q=qualified(t,2);if(q)add("TYPE",q,q.name,"",s,n);else unresolved++;
    }else if(word(t[0],"CREATE")&&(word(t[1],"INDEX")||word(t[1],"UNIQUE")&&word(t[2],"INDEX"))){
      const at=word(t[1],"UNIQUE")?3:2,on=find("ON");
      const q=qualified(t,on+1);
      if(!q||!id(t[at])){unresolved++;return;}
      const iq=qualified(t,at);
      if(iq&&iq.schema!==q.schema){unresolved++;return;}
      add("INDEX",q,iq?iq.name:value(t[at]),q.name,s,n);
    }else if(word(t[0],"CREATE")&&(word(t[1],"FUNCTION")||word(t[1],"OR")&&word(t[2],"REPLACE")&&word(t[3],"FUNCTION"))){
      const q=qualified(t,word(t[1],"OR")?4:2);
      if(q&&sym(t[q.next],"(")&&sym(t[q.next+1],")"))add("ROUTINE",q,q.name,"",s,n);else unresolved++;
    }else if(word(t[0],"CREATE")&&(word(t[1],"TRIGGER")||word(t[1],"CONSTRAINT")&&word(t[2],"TRIGGER"))){
      const q=qualified(t,find("ON")+1),at=word(t[1],"CONSTRAINT")?3:2;
      const fn=qualified(t,find("EXECUTE")+2);
      if(q&&id(t[at])&&fn&&sym(t[fn.next],"(")&&sym(t[fn.next+1],")")){
        const row=add("TRIGGER",q,value(t[at]),q.name,s,n);
        if(row){row.routineSchema=fn.schema;row.routineName=fn.name;}
      }else unresolved++;
    }else if(word(t[0],"ALTER")&&word(t[1],"TABLE")){
      const q=qualified(t,word(t[2],"ONLY")?3:2);
      const col=find("COLUMN"),constraint=find("CONSTRAINT");
      if(col>=0&&t.some(x=>word(x,"DEFAULT")||word(x,"GENERATED"))){
        if(q&&id(t[col+1]))add("ATTRIBUTE",q,value(t[col+1]),q.name,s,n);else unresolved++;
      }
      if(constraint>=0&&t.some(x=>word(x,"ADD"))){
        if(q&&id(t[constraint+1]))add("CONSTRAINT",q,value(t[constraint+1]),q.name,s,n);else unresolved++;
      }
    }
  });
  if(unresolved)stop();
  return {targets,statementCount:parsed.length,
    counts:Object.fromEntries(["TABLE","SEQUENCE","INDEX","TYPE","ROUTINE","TRIGGER","ATTRIBUTE","CONSTRAINT"]
      .map(kind=>[kind,targets.filter(t=>t.kind===kind).length]))};
}
module.exports={build};
