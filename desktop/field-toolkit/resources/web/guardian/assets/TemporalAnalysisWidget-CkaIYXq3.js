import{g as uw,r as Rn,u as hw,j as B,C as wm,a as dw,B as Cm,T as $m,L as vm,A as pw,b as Im,c as km,M as Sm,R as qc,d as fw,e as Nm,f as mw,h as gw,i as xw,X as Cp,Y as $p,k as vp,l as Ip,m as bw,n as kp,o as yw,p as ww,q as Cw}from"./index-DXurifdr.js";import{r as $w}from"./___vite-browser-external_commonjs-proxy-D5_6dbAO.js";function vw(n,e){for(var t=0;t<e.length;t++){const s=e[t];if(typeof s!="string"&&!Array.isArray(s)){for(const o in s)if(o!=="default"&&!(o in n)){const r=Object.getOwnPropertyDescriptor(s,o);r&&Object.defineProperty(n,o,r.get?r:{enumerable:!0,get:()=>s[o]})}}}return Object.freeze(Object.defineProperty(n,Symbol.toStringTag,{value:"Module"}))}const Iw=1e-7,kw=1e-4;class Tm{constructor(e,t){this.backend=e,this.dataMover=t,this.data=new WeakMap,this.dataIdsCount=0}get(e){return this.data.has(e)||this.dataMover.moveData(this.backend,e),this.data.get(e)}set(e,t){this.dataIdsCount++,this.data.set(e,t)}has(e){return this.data.has(e)}delete(e){return this.dataIdsCount--,this.data.delete(e)}numDataIds(){return this.dataIdsCount}}class Ou{refCount(e){return Vt("refCount")}incRef(e){return Vt("incRef")}timerAvailable(){return!0}time(e){return Vt("time")}read(e){return Vt("read")}readSync(e){return Vt("readSync")}readToGPU(e,t){return Vt("readToGPU")}numDataIds(){return Vt("numDataIds")}disposeData(e,t){return Vt("disposeData")}write(e,t,s){return Vt("write")}move(e,t,s,o,r){return Vt("move")}createTensorFromGPUData(e,t,s){return Vt("createTensorFromGPUData")}memory(){return Vt("memory")}floatPrecision(){return Vt("floatPrecision")}epsilon(){return this.floatPrecision()===32?Iw:kw}dispose(){return Vt("dispose")}}function Vt(n){throw new Error(`'${n}' not yet implemented or not found in the registry. This kernel may not be supported by the tfjs backend you have chosen`)}function Sw(n){let e=n.length,t=0;for(;e>0;)t=Math.random()*e|0,e--,Co(n,e,t)}function _u(n,e,t){return Math.max(n,Math.min(e,t))}function Lu(n){return n%2===0?n:n+1}function Co(n,e,t){const s=n[e];n[e]=n[t],n[t]=s}function Nw(n){let e=0;for(let t=0;t<n.length;t++)e+=n[t];return e}function k(n,e){if(!n)throw new Error(typeof e=="string"?e:e())}function Mu(n,e,t=""){k(Re(n,e),()=>t+` Shapes ${n} and ${e} must match`)}function Pu(n){k(n!=null,()=>"The input to the tensor constructor must be a non-null value.")}function q(n){if(n.length===0)return 1;let e=n[0];for(let t=1;t<n.length;t++)e*=n[t];return e}function Re(n,e){if(n===e)return!0;if(n==null||e==null||n.length!==e.length)return!1;for(let t=0;t<n.length;t++)if(n[t]!==e[t])return!1;return!0}function Eo(n){return n%1===0}function Kc(n){const e=Math.ceil(Math.sqrt(n));return[e,Math.ceil(n/e)]}function Io(n,e){return e<=n.length?n:n+" ".repeat(e-n.length)}function Sp(n,e=o=>0,t,s){return new Promise((o,r)=>{let i=0;const a=()=>{if(n()){o();return}i++;const l=e(i);if(t!=null&&i>=t){r();return}s!=null?s(a,l):setTimeout(a,l)};a()})}function Em(n,e){let t=1,s=-1;for(let r=0;r<n.length;++r)if(n[r]>=0)t*=n[r];else if(n[r]===-1){if(s!==-1)throw Error(`Shapes can only have 1 implicit size. Found -1 at dim ${s} and dim ${r}`);s=r}else if(n[r]<0)throw Error(`Shapes can not be < 0. Found ${n[r]} at dim ${r}`);if(s===-1){if(e>0&&e!==t)throw Error(`Size(${e}) must match the product of shape ${n}`);return n}if(t===0)throw Error(`Cannot infer the missing size in [${n}] when there are 0 elements`);if(e%t!==0)throw Error(`The implicit shape can't be a fractional number. Got ${e} / ${t}`);const o=n.slice();return o[s]=e/t,o}function Ce(n,e){const t=e.length;return n=n==null?e.map((s,o)=>o):[].concat(n),k(n.every(s=>s>=-t&&s<t),()=>`All values in axis param must be in range [-${t}, ${t}) but got axis ${n}`),k(n.every(s=>Eo(s)),()=>`All values in axis param must be integers but got axis ${n}`),n.map(s=>s<0?t+s:s)}function $s(n,e){const t=[],s=[],o=e!=null&&Array.isArray(e)&&e.length===0,r=e==null||o?null:Ce(e,n).sort();let i=0;for(let a=0;a<n.length;++a){if(r!=null){if(r[i]===a&&n[a]!==1)throw new Error(`Can't squeeze axis ${a} since its dim '${n[a]}' is not 1`);(r[i]==null||r[i]>a)&&n[a]===1&&(t.push(n[a]),s.push(a)),r[i]<=a&&i++}n[a]!==1&&(t.push(n[a]),s.push(a))}return{newShape:t,keptDims:s}}function $t(n,e){return Ye(n,e)}function Ye(n,e){let t=null;if(n==null||n==="float32")t=new Float32Array(e);else if(n==="int32")t=new Int32Array(e);else if(n==="bool")t=new Uint8Array(e);else if(n==="string")t=new Array(e);else throw new Error(`Unknown data type ${n}`);return t}function Tw(n,e){for(let t=0;t<n.length;t++){const s=n[t];if(isNaN(s)||!isFinite(s))throw Error(`A tensor of type ${e} being uploaded contains ${s}.`)}}function Ew(n){return n==="bool"||n==="complex64"||n==="float32"||n==="int32"||n==="string"}function Rm(n,e){return!(e==="complex64"||e==="float32"&&n!=="complex64"||e==="int32"&&n!=="float32"&&n!=="complex64"||e==="bool"&&n==="bool")}function va(n){if(n==="float32"||n==="int32")return 4;if(n==="complex64")return 8;if(n==="bool")return 1;throw new Error(`Unknown dtype ${n}`)}function Rw(n){if(n==null)return 0;let e=0;return n.forEach(t=>e+=t.length),e}function Rr(n){return typeof n=="string"||n instanceof String}function Dw(n){return typeof n=="boolean"}function Xc(n){return typeof n=="number"}function zo(n){return Array.isArray(n)?zo(n[0]):n instanceof Float32Array?"float32":n instanceof Int32Array||n instanceof Uint8Array||n instanceof Uint8ClampedArray?"int32":Xc(n)?"float32":Rr(n)?"string":Dw(n)?"bool":"float32"}function Yc(n){return!!(n&&n.constructor&&n.call&&n.apply)}function Zc(n,e){for(let t=e;t<n;++t)if(n%t===0)return t;return n}function ce(n){const e=n.length;if(e<2)return[];const t=new Array(e-1);t[e-2]=n[e-1];for(let s=e-3;s>=0;--s)t[s]=t[s+1]*n[s+1];return t}function Dm(n,e,t,s=!1){const o=new Array;if(e.length===1){const r=e[0]*(s?2:1);for(let i=0;i<r;i++)o[i]=t[n+i]}else{const r=e[0],i=e.slice(1),a=i.reduce((l,c)=>l*c)*(s?2:1);for(let l=0;l<r;l++)o[l]=Dm(n+l*a,i,t,s)}return o}function bn(n,e,t=!1){if(n.length===0)return e[0];const s=n.reduce((o,r)=>o*r)*(t?2:1);if(s===0)return[];if(s!==e.length)throw new Error(`[${n}] does not match the input size ${e.length}${t?" for a complex tensor":""}.`);return Dm(0,n,e,t)}function Aw(n,e){if(Array.isArray(n))return n;if(e==="float32")return n instanceof Float32Array?n:new Float32Array(n);if(e==="int32")return n instanceof Int32Array?n:new Int32Array(n);if(e==="bool"||e==="string")return Uint8Array.from(new Int32Array(n));throw new Error(`Unknown dtype ${e}`)}function Bu(n,e){const t=vt(n,e);for(let s=0;s<t.length;s++)t[s]=1;return t}function vt(n,e){if(e==null||e==="float32"||e==="complex64")return new Float32Array(n);if(e==="int32")return new Int32Array(n);if(e==="bool")return new Uint8Array(n);throw new Error(`Unknown data type ${e}`)}function Am(n,e){const t=n.reduce((s,o)=>s*o,1);if(e==null||e==="float32")return bn(n,new Float32Array(t));if(e==="int32")return bn(n,new Int32Array(t));if(e==="bool")return bn(n,new Uint8Array(t));throw new Error(`Unknown data type ${e}`)}function Qn(n){n.forEach(e=>{k(Number.isInteger(e)&&e>=0,()=>`Tensor must have a shape comprised of positive integers but got shape [${n}].`)})}function An(n,e,t){if(e===0)return 0;if(e===1)return n[0];let s=n[n.length-1];for(let o=0;o<n.length-1;++o)s+=t[o]*n[o];return s}function Vo(n,e,t){if(e===0)return[];if(e===1)return[n];const s=new Array(e);for(let o=0;o<s.length-1;++o)s[o]=Math.floor(n/t[o]),n-=s[o]*t[o];return s[s.length-1]=n,s}function zu(n){return n&&n.then&&typeof n.then=="function"}const Np="tfjsflags";class Fw{constructor(e){this.global=e,this.flags={},this.flagRegistry={},this.urlFlags={},this.getQueryParams=Ow,this.populateURLFlags()}setPlatform(e,t){this.platform!=null&&(W().getBool("IS_TEST")||W().getBool("PROD")||console.warn(`Platform ${this.platformName} has already been set. Overwriting the platform with ${e}.`)),this.platformName=e,this.platform=t}registerFlag(e,t,s){if(this.flagRegistry[e]={evaluationFn:t,setHook:s},this.urlFlags[e]!=null){const o=this.urlFlags[e];W().getBool("IS_TEST")||W().getBool("PROD")||console.warn(`Setting feature override from URL ${e}: ${o}.`),this.set(e,o)}}async getAsync(e){return e in this.flags?this.flags[e]:(this.flags[e]=await this.evaluateFlag(e),this.flags[e])}get(e){if(e in this.flags)return this.flags[e];const t=this.evaluateFlag(e);if(zu(t))throw new Error(`Flag ${e} cannot be synchronously evaluated. Please use getAsync() instead.`);return this.flags[e]=t,this.flags[e]}getNumber(e){return this.get(e)}getBool(e){return this.get(e)}getString(e){return this.get(e)}getFlags(){return this.flags}get features(){return this.flags}set(e,t){if(this.flagRegistry[e]==null)throw new Error(`Cannot set flag ${e} as it has not been registered.`);this.flags[e]=t,this.flagRegistry[e].setHook!=null&&this.flagRegistry[e].setHook(t)}evaluateFlag(e){if(this.flagRegistry[e]==null)throw new Error(`Cannot evaluate flag '${e}': no evaluation function found.`);return this.flagRegistry[e].evaluationFn()}setFlags(e){this.flags=Object.assign({},e)}reset(){this.flags={},this.urlFlags={},this.populateURLFlags()}populateURLFlags(){if(typeof this.global>"u"||typeof this.global.location>"u"||typeof this.global.location.search>"u")return;const e=this.getQueryParams(this.global.location.search);Np in e&&e[Np].split(",").forEach(s=>{const[o,r]=s.split(":");this.urlFlags[o]=Lw(o,r)})}}function Ow(n){const e={};return n.replace(/[?&]([^=?&]+)(?:=([^&]*))?/g,(t,...s)=>(_w(e,s[0],s[1]),s.join("="))),e}function _w(n,e,t){n[decodeURIComponent(e)]=decodeURIComponent(t||"")}function Lw(n,e){const t=e.toLowerCase();return t==="true"||t==="false"?t==="true":`${+t}`===t?+t:e}function W(){return Fm}let Fm=null;function Mw(n){Fm=n}let Nc;function Om(){if(Nc==null){let n;if(typeof window<"u")n=window;else if(typeof global<"u")n=global;else if(typeof process<"u")n=process;else if(typeof self<"u")n=self;else throw new Error("Could not find a global object");Nc=n}return Nc}function Pw(){const n=Om();return n._tfGlobals==null&&(n._tfGlobals=new Map),n._tfGlobals}function Vu(n,e){const t=Pw();if(t.has(n))return t.get(n);{const s=e();return t.set(n,s),t.get(n)}}const Ja="Abs",Dr="Acos",Ar="Acosh",Wo="Add",Wu="AddN",Uu="All",Gu="Any",Qa="ArgMax",el="ArgMin",Fr="Asin",Or="Asinh",_r="Atan",Lr="Atanh",Mr="Atan2",tl="AvgPool",Hu="AvgPoolGrad",nl="AvgPool3D",ju="AvgPool3DGrad",sl="BatchMatMul",ol="BatchToSpaceND",qu="Bincount",Ku="BitwiseAnd",Bw="BroadcastTo",_m="BroadcastArgs",Pr="Cast",Br="Ceil",zr="ClipByValue",Xu="Complex",rl="ComplexAbs",il="Concat",al="Conv2D",Yu="Conv2DBackpropFilter",ll="Conv2DBackpropInput",cl="Conv3D",Zu="Conv3DBackpropFilterV2",Ju="Conv3DBackpropInputV2",Vr="Cos",Wr="Cosh",Qu="Cumprod",ul="Cumsum",eh="CropAndResize",th="DenseBincount",nh="DepthToSpace",hl="DepthwiseConv2dNative",sh="DepthwiseConv2dNativeBackpropFilter",oh="DepthwiseConv2dNativeBackpropInput",Lm="Diag",dl="Dilation2D",Jc="Dilation2DBackpropInput",Qc="Dilation2DBackpropFilter",zw="Draw",Ur="RealDiv",rh="Einsum",Gr="Elu",ih="EluGrad",Hr="Erf",pl="Equal",jr="Exp",fl="ExpandDims",qr="Expm1",ah="FFT",lh="Fill",ch="FlipLeftRight",Kr="Floor",Xr="FloorDiv",ml="FusedBatchNorm",gl="GatherV2",Mm="GatherNd",xl="Greater",Yr="GreaterEqual",Zr="Identity",uh="IFFT",hh="Imag",Jr="IsFinite",Qr="IsInf",ei="IsNan",bl="LeakyRelu",yl="Less",wl="LessEqual",Pm="LinSpace",ti="Log",ni="Log1p",Cl="LogicalAnd",$l="LogicalNot",vl="LogicalOr",Vw="LogSoftmax",Il="LRN",dh="LRNGrad",kl="Max",si="Maximum",Sl="MaxPool",ph="MaxPoolGrad",Nl="MaxPool3D",fh="MaxPool3DGrad",Bm="MaxPoolWithArgmax",Tl="Mean",El="Min",oi="Minimum",Rl="MirrorPad",ri="Mod",zm="Multinomial",ii="Multiply",Dl="Neg",Al="NotEqual",mh="NonMaxSuppressionV3",gh="NonMaxSuppressionV4",xh="NonMaxSuppressionV5",Fl="OnesLike",Ol="OneHot",_l="Pack",Ll="PadV2",ai="Pow",Ml="Prelu",Pl="Prod",Vm="RaggedGather",Wm="RaggedRange",Um="RaggedTensorToTensor",bh="Range",yh="Real",li="Reciprocal",ci="Relu",Bl="Reshape",zl="ResizeNearestNeighbor",wh="ResizeNearestNeighborGrad",Vl="ResizeBilinear",Ch="ResizeBilinearGrad",ui="Relu6",Wl="Reverse",hi="Round",di="Rsqrt",Gm="ScatterNd",Hm="TensorScatterUpdate",jm="SearchSorted",Ul="Select",pi="Selu",Gl="Slice",fi="Sin",mi="Sinh",gi="Sign",xi="Sigmoid",bi="Softplus",yi="Sqrt",Hl="Sum",jl="SpaceToBatchND",ql="SplitV",Kl="Softmax",qm="SparseFillEmptyRows",Km="SparseReshape",Xm="SparseSegmentMean",Ym="SparseSegmentSum",Zm="SparseToDense",wi="SquaredDifference",$h="Square",vh="StaticRegexReplace",Ih="StridedSlice",Jm="StringNGrams",Qm="StringSplit",eg="StringToHashBucketFast",Ci="Sub",$i="Tan",vi="Tanh",Ii="Tile",kh="TopK",Sh="Transform",ko="Transpose",Nh="Unique",Xl="Unpack",Yl="UnsortedSegmentSum",Zl="ZerosLike",ki="Step",Ww="FromPixels",Th="RotateWithOffset",Ia="_FusedMatMul",ka="FusedConv2D",tg="FusedDepthwiseConv2D";function Kt(...n){W().getBool("IS_TEST")||W().getBool("PROD")||console.warn(...n)}const Sa=Vu("kernelRegistry",()=>new Map),eu=Vu("gradRegistry",()=>new Map);function Tp(n,e){const t=sg(n,e);return Sa.get(t)}function Ep(n){return eu.get(n)}function Rp(n){const e=Sa.entries(),t=[];for(;;){const{done:s,value:o}=e.next();if(s)break;const[r,i]=o,[a]=r.split("_");a===n&&t.push(i)}return t}function ng(n){const{kernelName:e,backendName:t}=n,s=sg(e,t);Sa.has(s)&&Kt(`The kernel '${e}' for backend '${t}' is already registered`),Sa.set(s,n)}function Uw(n){const{kernelName:e}=n;eu.has(e)&&W().getBool("DEBUG")&&Kt(`Overriding the gradient for '${e}'`),eu.set(e,n)}function sg(n,e){return`${e}_${n}`}function og(n){return n instanceof Float32Array||n instanceof Int32Array||n instanceof Uint8Array||n instanceof Uint8ClampedArray}var Tc,Dp;function Gw(){if(Dp)return Tc;Dp=1,Tc=e;var n=null;try{n=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0,1,13,2,96,0,1,127,96,4,127,127,127,127,1,127,3,7,6,0,1,1,1,1,1,6,6,1,127,1,65,0,11,7,50,6,3,109,117,108,0,1,5,100,105,118,95,115,0,2,5,100,105,118,95,117,0,3,5,114,101,109,95,115,0,4,5,114,101,109,95,117,0,5,8,103,101,116,95,104,105,103,104,0,0,10,191,1,6,4,0,35,0,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,126,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,127,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,128,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,129,34,4,66,32,135,167,36,0,32,4,167,11,36,1,1,126,32,0,173,32,1,173,66,32,134,132,32,2,173,32,3,173,66,32,134,132,130,34,4,66,32,135,167,36,0,32,4,167,11])),{}).exports}catch{}function e(I,$,R){this.low=I|0,this.high=$|0,this.unsigned=!!R}e.prototype.__isLong__,Object.defineProperty(e.prototype,"__isLong__",{value:!0});function t(I){return(I&&I.__isLong__)===!0}e.isLong=t;var s={},o={};function r(I,$){var R,O,P;return $?(I>>>=0,(P=0<=I&&I<256)&&(O=o[I],O)?O:(R=a(I,(I|0)<0?-1:0,!0),P&&(o[I]=R),R)):(I|=0,(P=-128<=I&&I<128)&&(O=s[I],O)?O:(R=a(I,I<0?-1:0,!1),P&&(s[I]=R),R))}e.fromInt=r;function i(I,$){if(isNaN(I))return $?b:x;if($){if(I<0)return b;if(I>=f)return N}else{if(I<=-m)return T;if(I+1>=m)return v}return I<0?i(-I,$).neg():a(I%p|0,I/p|0,$)}e.fromNumber=i;function a(I,$,R){return new e(I,$,R)}e.fromBits=a;var l=Math.pow;function c(I,$,R){if(I.length===0)throw Error("empty string");if(I==="NaN"||I==="Infinity"||I==="+Infinity"||I==="-Infinity")return x;if(typeof $=="number"?(R=$,$=!1):$=!!$,R=R||10,R<2||36<R)throw RangeError("radix");var O;if((O=I.indexOf("-"))>0)throw Error("interior hyphen");if(O===0)return c(I.substring(1),$,R).neg();for(var P=i(l(R,8)),M=x,z=0;z<I.length;z+=8){var H=Math.min(8,I.length-z),U=parseInt(I.substring(z,z+H),R);if(H<8){var j=i(l(R,H));M=M.mul(j).add(i(U))}else M=M.mul(P),M=M.add(i(U))}return M.unsigned=$,M}e.fromString=c;function u(I,$){return typeof I=="number"?i(I,$):typeof I=="string"?c(I,$):a(I.low,I.high,typeof $=="boolean"?$:I.unsigned)}e.fromValue=u;var h=65536,d=1<<24,p=h*h,f=p*p,m=f/2,g=r(d),x=r(0);e.ZERO=x;var b=r(0,!0);e.UZERO=b;var w=r(1);e.ONE=w;var y=r(1,!0);e.UONE=y;var C=r(-1);e.NEG_ONE=C;var v=a(-1,2147483647,!1);e.MAX_VALUE=v;var N=a(-1,-1,!0);e.MAX_UNSIGNED_VALUE=N;var T=a(0,-2147483648,!1);e.MIN_VALUE=T;var S=e.prototype;return S.toInt=function(){return this.unsigned?this.low>>>0:this.low},S.toNumber=function(){return this.unsigned?(this.high>>>0)*p+(this.low>>>0):this.high*p+(this.low>>>0)},S.toString=function($){if($=$||10,$<2||36<$)throw RangeError("radix");if(this.isZero())return"0";if(this.isNegative())if(this.eq(T)){var R=i($),O=this.div(R),P=O.mul(R).sub(this);return O.toString($)+P.toInt().toString($)}else return"-"+this.neg().toString($);for(var M=i(l($,6),this.unsigned),z=this,H="";;){var U=z.div(M),j=z.sub(U.mul(M)).toInt()>>>0,K=j.toString($);if(z=U,z.isZero())return K+H;for(;K.length<6;)K="0"+K;H=""+K+H}},S.getHighBits=function(){return this.high},S.getHighBitsUnsigned=function(){return this.high>>>0},S.getLowBits=function(){return this.low},S.getLowBitsUnsigned=function(){return this.low>>>0},S.getNumBitsAbs=function(){if(this.isNegative())return this.eq(T)?64:this.neg().getNumBitsAbs();for(var $=this.high!=0?this.high:this.low,R=31;R>0&&($&1<<R)==0;R--);return this.high!=0?R+33:R+1},S.isZero=function(){return this.high===0&&this.low===0},S.eqz=S.isZero,S.isNegative=function(){return!this.unsigned&&this.high<0},S.isPositive=function(){return this.unsigned||this.high>=0},S.isOdd=function(){return(this.low&1)===1},S.isEven=function(){return(this.low&1)===0},S.equals=function($){return t($)||($=u($)),this.unsigned!==$.unsigned&&this.high>>>31===1&&$.high>>>31===1?!1:this.high===$.high&&this.low===$.low},S.eq=S.equals,S.notEquals=function($){return!this.eq($)},S.neq=S.notEquals,S.ne=S.notEquals,S.lessThan=function($){return this.comp($)<0},S.lt=S.lessThan,S.lessThanOrEqual=function($){return this.comp($)<=0},S.lte=S.lessThanOrEqual,S.le=S.lessThanOrEqual,S.greaterThan=function($){return this.comp($)>0},S.gt=S.greaterThan,S.greaterThanOrEqual=function($){return this.comp($)>=0},S.gte=S.greaterThanOrEqual,S.ge=S.greaterThanOrEqual,S.compare=function($){if(t($)||($=u($)),this.eq($))return 0;var R=this.isNegative(),O=$.isNegative();return R&&!O?-1:!R&&O?1:this.unsigned?$.high>>>0>this.high>>>0||$.high===this.high&&$.low>>>0>this.low>>>0?-1:1:this.sub($).isNegative()?-1:1},S.comp=S.compare,S.negate=function(){return!this.unsigned&&this.eq(T)?T:this.not().add(w)},S.neg=S.negate,S.add=function($){t($)||($=u($));var R=this.high>>>16,O=this.high&65535,P=this.low>>>16,M=this.low&65535,z=$.high>>>16,H=$.high&65535,U=$.low>>>16,j=$.low&65535,K=0,X=0,Z=0,J=0;return J+=M+j,Z+=J>>>16,J&=65535,Z+=P+U,X+=Z>>>16,Z&=65535,X+=O+H,K+=X>>>16,X&=65535,K+=R+z,K&=65535,a(Z<<16|J,K<<16|X,this.unsigned)},S.subtract=function($){return t($)||($=u($)),this.add($.neg())},S.sub=S.subtract,S.multiply=function($){if(this.isZero())return x;if(t($)||($=u($)),n){var R=n.mul(this.low,this.high,$.low,$.high);return a(R,n.get_high(),this.unsigned)}if($.isZero())return x;if(this.eq(T))return $.isOdd()?T:x;if($.eq(T))return this.isOdd()?T:x;if(this.isNegative())return $.isNegative()?this.neg().mul($.neg()):this.neg().mul($).neg();if($.isNegative())return this.mul($.neg()).neg();if(this.lt(g)&&$.lt(g))return i(this.toNumber()*$.toNumber(),this.unsigned);var O=this.high>>>16,P=this.high&65535,M=this.low>>>16,z=this.low&65535,H=$.high>>>16,U=$.high&65535,j=$.low>>>16,K=$.low&65535,X=0,Z=0,J=0,te=0;return te+=z*K,J+=te>>>16,te&=65535,J+=M*K,Z+=J>>>16,J&=65535,J+=z*j,Z+=J>>>16,J&=65535,Z+=P*K,X+=Z>>>16,Z&=65535,Z+=M*j,X+=Z>>>16,Z&=65535,Z+=z*U,X+=Z>>>16,Z&=65535,X+=O*K+P*j+M*U+z*H,X&=65535,a(J<<16|te,X<<16|Z,this.unsigned)},S.mul=S.multiply,S.divide=function($){if(t($)||($=u($)),$.isZero())throw Error("division by zero");if(n){if(!this.unsigned&&this.high===-2147483648&&$.low===-1&&$.high===-1)return this;var R=(this.unsigned?n.div_u:n.div_s)(this.low,this.high,$.low,$.high);return a(R,n.get_high(),this.unsigned)}if(this.isZero())return this.unsigned?b:x;var O,P,M;if(this.unsigned){if($.unsigned||($=$.toUnsigned()),$.gt(this))return b;if($.gt(this.shru(1)))return y;M=b}else{if(this.eq(T)){if($.eq(w)||$.eq(C))return T;if($.eq(T))return w;var z=this.shr(1);return O=z.div($).shl(1),O.eq(x)?$.isNegative()?w:C:(P=this.sub($.mul(O)),M=O.add(P.div($)),M)}else if($.eq(T))return this.unsigned?b:x;if(this.isNegative())return $.isNegative()?this.neg().div($.neg()):this.neg().div($).neg();if($.isNegative())return this.div($.neg()).neg();M=x}for(P=this;P.gte($);){O=Math.max(1,Math.floor(P.toNumber()/$.toNumber()));for(var H=Math.ceil(Math.log(O)/Math.LN2),U=H<=48?1:l(2,H-48),j=i(O),K=j.mul($);K.isNegative()||K.gt(P);)O-=U,j=i(O,this.unsigned),K=j.mul($);j.isZero()&&(j=w),M=M.add(j),P=P.sub(K)}return M},S.div=S.divide,S.modulo=function($){if(t($)||($=u($)),n){var R=(this.unsigned?n.rem_u:n.rem_s)(this.low,this.high,$.low,$.high);return a(R,n.get_high(),this.unsigned)}return this.sub(this.div($).mul($))},S.mod=S.modulo,S.rem=S.modulo,S.not=function(){return a(~this.low,~this.high,this.unsigned)},S.and=function($){return t($)||($=u($)),a(this.low&$.low,this.high&$.high,this.unsigned)},S.or=function($){return t($)||($=u($)),a(this.low|$.low,this.high|$.high,this.unsigned)},S.xor=function($){return t($)||($=u($)),a(this.low^$.low,this.high^$.high,this.unsigned)},S.shiftLeft=function($){return t($)&&($=$.toInt()),($&=63)===0?this:$<32?a(this.low<<$,this.high<<$|this.low>>>32-$,this.unsigned):a(0,this.low<<$-32,this.unsigned)},S.shl=S.shiftLeft,S.shiftRight=function($){return t($)&&($=$.toInt()),($&=63)===0?this:$<32?a(this.low>>>$|this.high<<32-$,this.high>>$,this.unsigned):a(this.high>>$-32,this.high>=0?0:-1,this.unsigned)},S.shr=S.shiftRight,S.shiftRightUnsigned=function($){if(t($)&&($=$.toInt()),$&=63,$===0)return this;var R=this.high;if($<32){var O=this.low;return a(O>>>$|R<<32-$,R>>>$,this.unsigned)}else return $===32?a(R,0,this.unsigned):a(R>>>$-32,0,this.unsigned)},S.shru=S.shiftRightUnsigned,S.shr_u=S.shiftRightUnsigned,S.toSigned=function(){return this.unsigned?a(this.low,this.high,!1):this},S.toUnsigned=function(){return this.unsigned?this:a(this.low,this.high,!0)},S.toBytes=function($){return $?this.toBytesLE():this.toBytesBE()},S.toBytesLE=function(){var $=this.high,R=this.low;return[R&255,R>>>8&255,R>>>16&255,R>>>24,$&255,$>>>8&255,$>>>16&255,$>>>24]},S.toBytesBE=function(){var $=this.high,R=this.low;return[$>>>24,$>>>16&255,$>>>8&255,$&255,R>>>24,R>>>16&255,R>>>8&255,R&255]},e.fromBytes=function($,R,O){return O?e.fromBytesLE($,R):e.fromBytesBE($,R)},e.fromBytesLE=function($,R){return new e($[0]|$[1]<<8|$[2]<<16|$[3]<<24,$[4]|$[5]<<8|$[6]<<16|$[7]<<24,R)},e.fromBytesBE=function($,R){return new e($[4]<<24|$[5]<<16|$[6]<<8|$[7],$[0]<<24|$[1]<<16|$[2]<<8|$[3],R)},Tc}var rg=Gw();const ig=uw(rg),Hw=vw({__proto__:null,default:ig},[rg]);const Ps=ig||Hw;function Jl(n){return Ps.fromString(n,!0,16)}const ag=Jl("c3a5c85c97cb3127"),Ms=Jl("b492b66fbe98f273"),Et=Jl("9ae16a3b2f90404f");function tu(n){return n.xor(n.shru(47))}function lg(n,e,t){const s=n.slice(e,e+t);return Ps.fromBytes(Array.from(s),!0,!0)}function Be(n,e){return lg(n,e,8)}function Ap(n,e){return lg(n,e,4)}function pt(n,e){return e===0?n:n.shru(e).or(n.shl(64-e))}function ds(n,e,t=Jl("9ddfea08eb382d69")){let s=n.xor(e).mul(t);s=s.xor(s.shru(47));let o=e.xor(s).mul(t);return o=o.xor(o.shru(47)),o=o.mul(t),o}function jw(n,e,t,s,o,r){o=o.add(n),r=pt(r.add(o).add(s),21);const i=o;return o=o.add(e),o=o.add(t),r=r.add(pt(o,44)),[o.add(s),r.add(i)]}function Ji(n,e,t,s){return jw(Be(n,e),Be(n,e+8),Be(n,e+16),Be(n,e+24),t,s)}function qw(n,e=n.length){if(e>=8){const t=Et.add(e*2),s=Be(n,0).add(Et),o=Be(n,e-8),r=pt(o,37).mul(t).add(s),i=pt(s,25).add(o).mul(t);return ds(r,i,t)}if(e>=4){const t=Et.add(e*2),s=Ap(n,0);return ds(s.shl(3).add(e),Ap(n,e-4),t)}if(e>0){const t=n[0],s=n[e>>1],o=n[e-1],r=t+(s<<8),i=e+(o<<2);return tu(Et.mul(r).xor(ag.mul(i))).mul(Et)}return Et}function Kw(n,e=n.length){const t=Et.add(e*2),s=Be(n,0).mul(Ms),o=Be(n,8),r=Be(n,e-8).mul(t),i=Be(n,e-16).mul(Et);return ds(pt(s.add(o),43).add(pt(r,30)).add(i),s.add(pt(o.add(Et),18)).add(r),t)}function Xw(n,e=n.length){const t=Et.add(e*2),s=Be(n,0).mul(Et),o=Be(n,8),r=Be(n,e-8).mul(t),i=Be(n,e-16).mul(Et),a=pt(s.add(o),43).add(pt(r,30)).add(i),l=ds(a,s.add(pt(o.add(Et),18)).add(r),t),c=Be(n,16).mul(t),u=Be(n,24),h=a.add(Be(n,e-32)).mul(t),d=l.add(Be(n,e-24)).mul(t);return ds(pt(c.add(u),43).add(pt(h,30)).add(d),c.add(pt(u.add(s),18)).add(h),t)}function Yw(n,e=n.length){const t=Ps.fromNumber(81,!0);if(e<=32)return e<=16?qw(n,e):Kw(n,e);if(e<=64)return Xw(n,e);let s=t,o=t.mul(Ms).add(113),r=tu(o.mul(Et).add(113)).mul(Et),i=[Ps.UZERO,Ps.UZERO],a=[Ps.UZERO,Ps.UZERO];s=s.mul(Et).add(Be(n,0));let l=0;const c=(e-1>>6)*64,u=c+(e-1&63)-63;do s=pt(s.add(o).add(i[0]).add(Be(n,l+8)),37).mul(Ms),o=pt(o.add(i[1]).add(Be(n,l+48)),42).mul(Ms),s=s.xor(a[1]),o=o.add(i[0]).add(Be(n,l+40)),r=pt(r.add(a[0]),33).mul(Ms),i=Ji(n,l,i[1].mul(Ms),s.add(a[0])),a=Ji(n,l+32,r.add(a[1]),o.add(Be(n,l+16))),[r,s]=[s,r],l+=64;while(l!==c);const h=Ms.add(r.and(255).shl(1));return l=u,a[0]=a[0].add(e-1&63),i[0]=i[0].add(a[0]),a[0]=a[0].add(i[0]),s=pt(s.add(o).add(i[0]).add(Be(n,l+8)),37).mul(h),o=pt(o.add(i[1]).add(Be(n,l+48)),42).mul(h),s=s.xor(a[1].mul(9)),o=o.add(i[0].mul(9).add(Be(n,l+40))),r=pt(r.add(a[0]),33).mul(h),i=Ji(n,l,i[1].mul(h),s.add(a[0])),a=Ji(n,l+32,r.add(a[1]),o.add(Be(n,l+16))),[r,s]=[s,r],ds(ds(i[0],a[0],h).add(tu(o).mul(ag)).add(r),ds(i[1],a[1],h).add(s),h)}function vs(n,e){return e==="string"?ps(n):lo([n],e)}function Zw(n,e){return n instanceof Float32Array&&e==="float32"||n instanceof Int32Array&&e==="int32"||n instanceof Uint8Array&&e==="bool"}function lo(n,e){if(e==="string")throw new Error("Cannot convert a string[] to a TypedArray");if(Array.isArray(n)&&(n=Ks(n)),W().getBool("DEBUG")&&Tw(n,e),Zw(n,e))return n;if(e==null||e==="float32"||e==="complex64")return new Float32Array(n);if(e==="int32")return new Int32Array(n);if(e==="bool"){const t=new Uint8Array(n.length);for(let s=0;s<t.length;++s)Math.round(n[s])!==0&&(t[s]=1);return t}else throw new Error(`Unknown data type ${e}`)}function Ot(){return W().platform.now()}function ps(n,e="utf-8"){return e=e||"utf-8",W().platform.encode(n,e)}function gs(n,e="utf-8"){return e=e||"utf-8",W().platform.decode(n,e)}function an(n){return W().platform.isTypedArray!=null?W().platform.isTypedArray(n):og(n)}function Ks(n,e=[],t=!1){if(e==null&&(e=[]),typeof n=="boolean"||typeof n=="number"||typeof n=="string"||zu(n)||n==null||an(n)&&t)e.push(n);else if(Array.isArray(n)||an(n))for(let s=0;s<n.length;++s)Ks(n[s],e,t);else{let s=-1;for(const o of Object.keys(n))/^([1-9]+[0-9]*|0)$/.test(o)&&(s=Math.max(s,Number(o)));for(let o=0;o<=s;o++)Ks(n[o],e,t)}return e}class Jw{constructor(e,t){this.backendTimer=e,this.logger=t,t==null&&(this.logger=new eC)}profileKernel(e,t,s){let o;const r=()=>{o=s()};let i;const a=Ot();if(this.backendTimer.timerAvailable())i=this.backendTimer.time(r);else{r();for(const c of o)c.dataSync();i=Promise.resolve({kernelMs:Ot()-a})}if(W().getBool("CHECK_COMPUTATION_FOR_ERRORS"))for(let c=0;c<o.length;c++){const u=o[c];u.data().then(h=>{Qw(h,u.dtype,e)})}return{kernelName:e,outputs:o,inputs:t,timeMs:i.then(c=>c.kernelMs),extraInfo:i.then(c=>c.getExtraProfileInfo!=null?c.getExtraProfileInfo():"")}}logKernelProfile(e){const{kernelName:t,outputs:s,timeMs:o,inputs:r,extraInfo:i}=e;s.forEach(a=>{Promise.all([a.data(),o,i]).then(l=>{this.logger.logKernelProfile(t,a,l[0],l[1],r,l[2])})})}}function Qw(n,e,t){if(e!=="float32")return!1;for(let s=0;s<n.length;s++){const o=n[s];if(isNaN(o)||!isFinite(o))return console.warn(`Found ${o} in the result of '${t}'`),!0}return!1}class eC{logKernelProfile(e,t,s,o,r,i){const a=typeof o=="number"?Io(`${o}ms`,9):o.error,l=Io(e,25),c=t.rank,u=t.size,h=Io(t.shape.toString(),14);let d="";for(const p in r){const f=r[p];if(f!=null){const m=f.shape||t.shape,g=m.length;d+=`${p}: ${g}D ${g>0?m:""} `}}console.log(`%c${l}	%c${a}	%c${c}D ${h}	%c${u}	%c${d}	%c${i}`,"font-weight:bold","color:red","color:blue","color: orange","color: green","color: steelblue")}}function tC(n,e,t){const s={},o={};for(let l=0;l<e.length;l++)s[e[l].id]=!0;for(let l=0;l<n.length;l++){const c=n[l],u=c.inputs;for(const h in u){const d=u[h];let p=!1;for(let f=0;f<e.length;f++)if(s[d.id]){c.outputs.forEach(m=>s[m.id]=!0),p=!0,o[c.id]=!0;break}if(p)break}}const r={};r[t.id]=!0;const i={};for(let l=n.length-1;l>=0;l--){const c=n[l],u=c.inputs;for(let h=0;h<c.outputs.length;h++)if(r[c.outputs[h].id]){for(const d in u)r[u[d].id]=!0,i[c.id]=!0;break}}const a=[];for(let l=0;l<n.length;l++){const c=n[l];if(o[c.id]&&i[c.id]){const u={};for(const d in c.inputs){const p=c.inputs[d];s[p.id]&&(u[d]=p)}const h=Object.assign({},c);h.inputs=u,h.outputs=c.outputs,a.push(h)}}return a}function nC(n,e,t,s){for(let o=e.length-1;o>=0;o--){const r=e[o],i=[];if(r.outputs.forEach(l=>{const c=n[l.id];c!=null?i.push(c):i.push(null)}),r.gradient==null)throw new Error(`Cannot compute gradient: gradient function not found for ${r.kernelName}.`);const a=r.gradient(i);for(const l in r.inputs){if(!(l in a))throw new Error(`Cannot backprop through input ${l}. Available gradients found: ${Object.keys(a)}.`);const c=t(()=>a[l]());if(c.dtype!=="float32")throw new Error(`Error in gradient for op ${r.kernelName}. The gradient of input ${l} must have 'float32' dtype, but has '${c.dtype}'`);const u=r.inputs[l];if(!Re(c.shape,u.shape))throw new Error(`Error in gradient for op ${r.kernelName}. The gradient of input '${l}' has shape '${c.shape}', which does not match the shape of the input '${u.shape}'`);if(n[u.id]==null)n[u.id]=c;else{const h=n[u.id];n[u.id]=s(h,c),h.dispose()}}}}const Fp=20,sr=3,Ec=7;function sC(n,e,t,s){const o=ce(e),r=oC(n,e,t,o),i=e.length,a=ha(n,e,t,o,r),l=["Tensor"];return s&&(l.push(`  dtype: ${t}`),l.push(`  rank: ${i}`),l.push(`  shape: [${e}]`),l.push("  values:")),l.push(a.map(c=>"    "+c).join(`
`)),l.join(`
`)}function oC(n,e,t,s){const o=q(e),r=s[s.length-1],i=new Array(r).fill(0),a=e.length,l=t==="complex64"?lr(n):n;if(a>1)for(let c=0;c<o/r;c++){const u=c*r;for(let h=0;h<r;h++)i[h]=Math.max(i[h],ar(l[u+h],0,t).length)}return i}function ar(n,e,t){let s;return Array.isArray(n)?s=`${parseFloat(n[0].toFixed(Ec))} + ${parseFloat(n[1].toFixed(Ec))}j`:Rr(n)?s=`'${n}'`:t==="bool"?s=cg(n):s=parseFloat(n.toFixed(Ec)).toString(),Io(s,e)}function cg(n){return n===0?"false":"true"}function ha(n,e,t,s,o,r=!0){const i=t==="complex64"?2:1,a=e[0],l=e.length;if(l===0){if(t==="complex64"){const m=lr(n);return[ar(m[0],0,t)]}return t==="bool"?[cg(n[0])]:[n[0].toString()]}if(l===1){if(a>Fp){const g=sr*i;let x=Array.from(n.slice(0,g)),b=Array.from(n.slice((a-sr)*i,a*i));return t==="complex64"&&(x=lr(x),b=lr(b)),["["+x.map((w,y)=>ar(w,o[y],t)).join(", ")+", ..., "+b.map((w,y)=>ar(w,o[a-sr+y],t)).join(", ")+"]"]}return["["+(t==="complex64"?lr(n):Array.from(n)).map((g,x)=>ar(g,o[x],t)).join(", ")+"]"]}const c=e.slice(1),u=s.slice(1),h=s[0]*i,d=[];if(a>Fp){for(let m=0;m<sr;m++){const g=m*h,x=g+h;d.push(...ha(n.slice(g,x),c,t,u,o,!1))}d.push("...");for(let m=a-sr;m<a;m++){const g=m*h,x=g+h;d.push(...ha(n.slice(g,x),c,t,u,o,m===a-1))}}else for(let m=0;m<a;m++){const g=m*h,x=g+h;d.push(...ha(n.slice(g,x),c,t,u,o,m===a-1))}const p=l===2?",":"";d[0]="["+(a>0?d[0]+p:"");for(let m=1;m<d.length-1;m++)d[m]=" "+d[m]+p;let f=`,
`;for(let m=2;m<l;m++)f+=`
`;return d[d.length-1]=" "+d[d.length-1]+"]"+(r?"":f),d}function lr(n){const e=[];for(let t=0;t<n.length;t+=2)e.push([n[t],n[t+1]]);return e}class bt{constructor(e,t,s){if(this.dtype=t,this.shape=e.slice(),this.size=q(e),s!=null){const o=s.length;k(o===this.size,()=>`Length of values '${o}' does not match the size inferred by the shape '${this.size}'.`)}if(t==="complex64")throw new Error("complex64 dtype TensorBuffers are not supported. Please create a TensorBuffer for the real and imaginary parts separately and call tf.complex(real, imag).");this.values=s||Ye(t,this.size),this.strides=ce(e)}set(e,...t){t.length===0&&(t=[0]),k(t.length===this.rank,()=>`The number of provided coordinates (${t.length}) must match the rank (${this.rank})`);const s=this.locToIndex(t);this.values[s]=e}get(...e){e.length===0&&(e=[0]);let t=0;for(const o of e){if(o<0||o>=this.shape[t]){const r=`Requested out of range element at ${e}.   Buffer shape=${this.shape}`;throw new Error(r)}t++}let s=e[e.length-1];for(let o=0;o<e.length-1;++o)s+=this.strides[o]*e[o];return this.values[s]}locToIndex(e){if(this.rank===0)return 0;if(this.rank===1)return e[0];let t=e[e.length-1];for(let s=0;s<e.length-1;++s)t+=this.strides[s]*e[s];return t}indexToLoc(e){if(this.rank===0)return[];if(this.rank===1)return[e];const t=new Array(this.shape.length);for(let s=0;s<t.length-1;++s)t[s]=Math.floor(e/this.strides[s]),e-=t[s]*this.strides[s];return t[t.length-1]=e,t}get rank(){return this.shape.length}toTensor(){return mn().makeTensor(this.values,this.shape,this.dtype)}}let mn=null,$o=null;function rC(n){mn=n}function iC(n){$o=n}class rt{constructor(e,t,s,o){this.kept=!1,this.isDisposedInternal=!1,this.shape=e.slice(),this.dtype=t||"float32",this.size=q(e),this.strides=ce(e),this.dataId=s,this.id=o,this.rankType=this.rank<5?this.rank.toString():"higher"}get rank(){return this.shape.length}async buffer(){const e=await this.data();return $o.buffer(this.shape,this.dtype,e)}bufferSync(){return $o.buffer(this.shape,this.dtype,this.dataSync())}async array(){const e=await this.data();return bn(this.shape,e,this.dtype==="complex64")}arraySync(){return bn(this.shape,this.dataSync(),this.dtype==="complex64")}async data(){this.throwIfDisposed();const e=mn().read(this.dataId);if(this.dtype==="string"){const t=await e;try{return t.map(s=>gs(s))}catch{throw new Error("Failed to decode the string bytes into utf-8. To get the original bytes, call tensor.bytes().")}}return e}dataToGPU(e){return this.throwIfDisposed(),mn().readToGPU(this.dataId,e)}dataSync(){this.throwIfDisposed();const e=mn().readSync(this.dataId);if(this.dtype==="string")try{return e.map(t=>gs(t))}catch{throw new Error("Failed to decode the string bytes into utf-8. To get the original bytes, call tensor.bytes().")}return e}async bytes(){this.throwIfDisposed();const e=await mn().read(this.dataId);return this.dtype==="string"?e:new Uint8Array(e.buffer)}dispose(){this.isDisposed||(this.kerasMask&&this.kerasMask.dispose(),mn().disposeTensor(this),this.isDisposedInternal=!0)}get isDisposed(){return this.isDisposedInternal}throwIfDisposed(){if(this.isDisposed)throw new Error("Tensor is disposed.")}print(e=!1){return $o.print(this,e)}clone(){return this.throwIfDisposed(),$o.clone(this)}toString(e=!1){const t=this.dataSync();return sC(t,this.shape,this.dtype,e)}cast(e){return this.throwIfDisposed(),$o.cast(this,e)}variable(e=!0,t,s){return this.throwIfDisposed(),mn().makeVariable(this,e,t,s)}}Object.defineProperty(rt,Symbol.hasInstance,{value:n=>!!n&&n.data!=null&&n.dataSync!=null&&n.throwIfDisposed!=null});function G(){return Vu("Tensor",()=>rt)}G();class Na extends rt{constructor(e,t,s,o){super(e.shape,e.dtype,e.dataId,o),this.trainable=t,this.name=s}assign(e){if(e.dtype!==this.dtype)throw new Error(`dtype of the new value (${e.dtype}) and previous value (${this.dtype}) must match`);if(!Re(e.shape,this.shape))throw new Error(`shape of the new value (${e.shape}) and previous value (${this.shape}) must match`);mn().disposeTensor(this),this.dataId=e.dataId,mn().incRef(this,null)}dispose(){mn().disposeVariable(this),this.isDisposedInternal=!0}}Object.defineProperty(Na,Symbol.hasInstance,{value:n=>n instanceof rt&&n.assign!=null&&n.assign instanceof Function});var Op;(function(n){n.R0="R0",n.R1="R1",n.R2="R2",n.R3="R3",n.R4="R4",n.R5="R5",n.R6="R6"})(Op||(Op={}));var nu;(function(n){n.float32="float32",n.int32="int32",n.bool="int32",n.complex64="complex64"})(nu||(nu={}));var su;(function(n){n.float32="float32",n.int32="int32",n.bool="bool",n.complex64="complex64"})(su||(su={}));var ou;(function(n){n.float32="float32",n.int32="float32",n.bool="float32",n.complex64="complex64"})(ou||(ou={}));var ru;(function(n){n.float32="complex64",n.int32="complex64",n.bool="complex64",n.complex64="complex64"})(ru||(ru={}));const aC={float32:ou,int32:nu,bool:su,complex64:ru};function Gt(n,e){if(n==="string"||e==="string"){if(n==="string"&&e==="string")return"string";throw new Error(`Can not upcast ${n} with ${e}`)}return aC[n][e]}function Eh(n){return Gt(n,"int32")}function ug(n){return n!=null&&typeof n=="object"&&"texture"in n&&n.texture instanceof WebGLTexture}function hg(n){return typeof GPUBuffer<"u"&&n!=null&&typeof n=="object"&&"buffer"in n&&n.buffer instanceof GPUBuffer}function Je(n,e){if(n.dtype===e.dtype)return[n,e];const t=Gt(n.dtype,e.dtype);return[n.cast(t),e.cast(t)]}function dg(n){const e=[];return pg(n,e,new Set),e}function pg(n,e,t){if(n==null)return;if(n instanceof rt){e.push(n);return}if(!lC(n))return;const s=n;for(const o in s){const r=s[o];t.has(r)||(t.add(r),pg(r,e,t))}}function lC(n){return Array.isArray(n)||typeof n=="object"}function Rc(n){return n.kernelName!=null}class _p{constructor(){this.registeredVariables={},this.nextTapeNodeId=0,this.numBytes=0,this.numTensors=0,this.numStringTensors=0,this.numDataBuffers=0,this.gradientDepth=0,this.kernelDepth=0,this.scopeStack=[],this.numDataMovesStack=[],this.nextScopeId=0,this.tensorInfo=new WeakMap,this.profiling=!1,this.activeProfile={newBytes:0,newTensors:0,peakBytes:0,kernels:[],result:null,get kernelNames(){return Array.from(new Set(this.kernels.map(e=>e.name)))}}}dispose(){for(const e in this.registeredVariables)this.registeredVariables[e].dispose()}}class Ro{constructor(e){this.ENV=e,this.registry={},this.registryFactory={},this.pendingBackendInitId=0,this.state=new _p}async ready(){if(this.pendingBackendInit!=null)return this.pendingBackendInit.then(()=>{});if(this.backendInstance!=null)return;const e=this.getSortedBackends();for(let t=0;t<e.length;t++){const s=e[t];if(await this.initializeBackend(s).success){await this.setBackend(s);return}}throw new Error("Could not initialize any backends, all backend initializations failed.")}get backend(){if(this.pendingBackendInit!=null)throw new Error(`Backend '${this.backendName}' has not yet been initialized. Make sure to await tf.ready() or await tf.setBackend() before calling other methods`);if(this.backendInstance==null){const{name:e,asyncInit:t}=this.initializeBackendsAndReturnBest();if(t)throw new Error(`The highest priority backend '${e}' has not yet been initialized. Make sure to await tf.ready() or await tf.setBackend() before calling other methods`);this.setBackend(e)}return this.backendInstance}backendNames(){return Object.keys(this.registryFactory)}findBackend(e){if(!(e in this.registry))if(e in this.registryFactory){const{asyncInit:t}=this.initializeBackend(e);if(t)return null}else return null;return this.registry[e]}findBackendFactory(e){return e in this.registryFactory?this.registryFactory[e].factory:null}registerBackend(e,t,s=1){return e in this.registryFactory?(Kt(`${e} backend was already registered. Reusing existing backend factory.`),!1):(this.registryFactory[e]={factory:t,priority:s},!0)}async setBackend(e){if(this.registryFactory[e]==null)throw new Error(`Backend name '${e}' not found in registry`);if(this.backendName=e,this.registry[e]==null){this.backendInstance=null;const{success:t,asyncInit:s}=this.initializeBackend(e);if(!(s?await t:t))return!1}return this.backendInstance=this.registry[e],this.setupRegisteredKernels(),this.profiler=new Jw(this.backendInstance),!0}setupRegisteredKernels(){Rp(this.backendName).forEach(t=>{t.setupFunc!=null&&t.setupFunc(this.backendInstance)})}disposeRegisteredKernels(e){Rp(e).forEach(s=>{s.disposeFunc!=null&&s.disposeFunc(this.registry[e])})}initializeBackend(e){const t=this.registryFactory[e];if(t==null)throw new Error(`Cannot initialize backend ${e}, no registration found.`);try{const s=t.factory();if(s&&!(s instanceof Ou)&&typeof s.then=="function"){const o=++this.pendingBackendInitId,r=s.then(i=>o<this.pendingBackendInitId?!1:(this.registry[e]=i,this.pendingBackendInit=null,!0)).catch(i=>(o<this.pendingBackendInitId||(this.pendingBackendInit=null,Kt(`Initialization of backend ${e} failed`),Kt(i.stack||i.message)),!1));return this.pendingBackendInit=r,{success:r,asyncInit:!0}}else return this.registry[e]=s,{success:!0,asyncInit:!1}}catch(s){return Kt(`Initialization of backend ${e} failed`),Kt(s.stack||s.message),{success:!1,asyncInit:!1}}}removeBackend(e){if(!(e in this.registryFactory))throw new Error(`${e} backend not found in registry`);this.backendName===e&&this.pendingBackendInit!=null&&this.pendingBackendInitId++,e in this.registry&&(this.disposeRegisteredKernels(e),this.registry[e].dispose(),delete this.registry[e]),delete this.registryFactory[e],this.backendName===e&&(this.pendingBackendInit=null,this.backendName=null,this.backendInstance=null)}getSortedBackends(){if(Object.keys(this.registryFactory).length===0)throw new Error("No backend found in registry.");return Object.keys(this.registryFactory).sort((e,t)=>this.registryFactory[t].priority-this.registryFactory[e].priority)}initializeBackendsAndReturnBest(){const e=this.getSortedBackends();for(let t=0;t<e.length;t++){const s=e[t],{success:o,asyncInit:r}=this.initializeBackend(s);if(r||o)return{name:s,asyncInit:r}}throw new Error("Could not initialize any backends, all backend initializations failed.")}moveData(e,t){const s=this.state.tensorInfo.get(t),o=s.backend,r=this.readSync(t),i=o.refCount(t);o.disposeData(t,!0),s.backend=e,e.move(t,r,s.shape,s.dtype,i),this.shouldCheckForMemLeaks()&&this.state.numDataMovesStack[this.state.numDataMovesStack.length-1]++}tidy(e,t){let s=null;if(t==null){if(typeof e!="function")throw new Error("Please provide a function to tidy()");t=e}else{if(typeof e!="string"&&!(e instanceof String))throw new Error("When calling with two arguments, the first argument to tidy() must be a string");if(typeof t!="function")throw new Error("When calling with two arguments, the 2nd argument to tidy() must be a function");s=e}let o;return this.scopedRun(()=>this.startScope(s),()=>this.endScope(o),()=>(o=t(),o instanceof Promise&&console.error("Cannot return a Promise inside of tidy."),o))}scopedRun(e,t,s){e();try{const o=s();return t(),o}catch(o){throw t(),o}}nextTensorId(){return Ro.nextTensorId++}nextVariableId(){return Ro.nextVariableId++}clone(e){const t=F.runKernel(Zr,{x:e}),s={x:e},o=i=>({x:()=>{const a="float32",l={x:i},c={dtype:a};return F.runKernel(Pr,l,c)}}),r=[];return this.addTapeNode(this.state.activeScope.name,s,[t],o,r,{}),t}runKernel(e,t,s){if(this.backendName==null&&this.backend,!(Tp(e,this.backendName)!=null))throw new Error(`Kernel '${e}' not registered for backend '${this.backendName}'`);return this.runKernelFunc({kernelName:e,inputs:t,attrs:s})}shouldCheckForMemLeaks(){return this.ENV.getBool("IS_TEST")}checkKernelForMemLeak(e,t,s){const o=this.backend.numDataIds();let r=0;s.forEach(l=>{r+=l.dtype==="complex64"?3:1});const i=this.state.numDataMovesStack[this.state.numDataMovesStack.length-1],a=o-t-r-i;if(a>0)throw new Error(`Backend '${this.backendName}' has an internal memory leak (${a} data ids) after running '${e}'`)}runKernelFunc(e){let t,s=[];const o=this.isTapeOn(),r=this.state.numBytes,i=this.state.numTensors;this.shouldCheckForMemLeaks()&&this.state.numDataMovesStack.push(0);let a;this.backendName==null&&this.backend;let l;const c=Rc(e)?e.kernelName:this.state.activeScope!=null?this.state.activeScope.name:"";if(Rc(e)){const{kernelName:f,inputs:m,attrs:g}=e;this.backendName==null&&this.backend;const x=Tp(f,this.backendName);k(x!=null,()=>`Cannot find registered kernel '${f}' for backend '${this.backendName}'`),a=()=>{const b=this.backend.numDataIds();l=x.kernelFunc({inputs:m,attrs:g,backend:this.backend});const w=Array.isArray(l)?l:[l];this.shouldCheckForMemLeaks()&&this.checkKernelForMemLeak(f,b,w);const y=w.map(C=>C.rank!=null?C:this.makeTensorFromTensorInfo(C));if(o){const C=this.getTensorsForGradient(f,m,y);s=this.saveTensorsForBackwardMode(C)}return y}}else{const{forwardFunc:f}=e,m=g=>{o&&(s=g.map(x=>this.keep(this.clone(x))))};a=()=>{const g=this.backend.numDataIds();l=this.tidy(()=>f(this.backend,m));const x=Array.isArray(l)?l:[l];return this.shouldCheckForMemLeaks()&&this.checkKernelForMemLeak(c,g,x),x}}const{inputs:u,attrs:h}=e,d=Rc(e)?null:e.backwardsFunc;let p;return this.scopedRun(()=>this.state.kernelDepth++,()=>this.state.kernelDepth--,()=>{!this.ENV.getBool("DEBUG")&&!this.state.profiling?t=a():(p=this.profiler.profileKernel(c,u,()=>a()),this.ENV.getBool("DEBUG")&&this.profiler.logKernelProfile(p),t=p.outputs)}),o&&this.addTapeNode(c,u,t,d,s,h),this.state.profiling&&this.state.activeProfile.kernels.push({name:c,bytesAdded:this.state.numBytes-r,totalBytesSnapshot:this.state.numBytes,tensorsAdded:this.state.numTensors-i,totalTensorsSnapshot:this.state.numTensors,inputShapes:Object.keys(u).map(f=>u[f]!=null?u[f].shape:null),outputShapes:t.map(f=>f.shape),kernelTimeMs:p.timeMs,extraInfo:p.extraInfo}),Array.isArray(l)?t:t[0]}saveTensorsForBackwardMode(e){return e.map(s=>this.keep(this.clone(s)))}getTensorsForGradient(e,t,s){const o=Ep(e);if(o!=null){const r=o.inputsToSave||[],i=o.outputsToSave||[];let a;o.saveAllInputs?(k(Array.isArray(t),()=>"saveAllInputs is true, expected inputs to be an array."),a=Object.keys(t).map(c=>t[c])):a=r.map(c=>t[c]);const l=s.filter((c,u)=>i[u]);return a.concat(l)}return[]}makeTensor(e,t,s,o){if(e==null)throw new Error("Values passed to engine.makeTensor() are null");s=s||"float32",o=o||this.backend;let r=e;s==="string"&&Rr(e[0])&&(r=e.map(l=>ps(l)));const i=o.write(r,t,s),a=new rt(t,s,i,this.nextTensorId());if(this.trackTensor(a,o),s==="string"){const l=this.state.tensorInfo.get(i),c=Rw(r);this.state.numBytes+=c-l.bytes,l.bytes=c}return a}makeTensorFromDataId(e,t,s,o){s=s||"float32";const r={dataId:e,shape:t,dtype:s};return this.makeTensorFromTensorInfo(r,o)}makeTensorFromTensorInfo(e,t){const{dataId:s,shape:o,dtype:r}=e,i=new rt(o,r,s,this.nextTensorId());return this.trackTensor(i,t),i}makeVariable(e,t=!0,s,o){s=s||this.nextVariableId().toString(),o!=null&&o!==e.dtype&&(e=e.cast(o));const r=new Na(e,t,s,this.nextTensorId());if(this.state.registeredVariables[r.name]!=null)throw new Error(`Variable with name ${r.name} was already registered`);return this.state.registeredVariables[r.name]=r,this.incRef(r,this.backend),r}trackTensor(e,t){this.state.numTensors++,e.dtype==="string"&&this.state.numStringTensors++;let s=0;e.dtype!=="complex64"&&e.dtype!=="string"&&(s=e.size*va(e.dtype)),this.state.numBytes+=s,this.state.tensorInfo.has(e.dataId)||(this.state.numDataBuffers++,this.state.tensorInfo.set(e.dataId,{backend:t||this.backend,dtype:e.dtype,shape:e.shape,bytes:s})),e instanceof Na||this.track(e)}incRef(e,t){this.trackTensor(e,t),this.backend.incRef(e.dataId)}removeDataId(e,t){this.state.tensorInfo.has(e)&&this.state.tensorInfo.get(e).backend===t&&(this.state.tensorInfo.delete(e),this.state.numDataBuffers--)}disposeTensor(e){if(!this.state.tensorInfo.has(e.dataId))return;const t=this.state.tensorInfo.get(e.dataId);if(this.state.numTensors--,e.dtype==="string"&&(this.state.numStringTensors--,this.state.numBytes-=t.bytes),e.dtype!=="complex64"&&e.dtype!=="string"){const s=e.size*va(e.dtype);this.state.numBytes-=s}t.backend.disposeData(e.dataId)&&this.removeDataId(e.dataId,t.backend)}disposeVariables(){for(const e in this.state.registeredVariables){const t=this.state.registeredVariables[e];this.disposeVariable(t)}}disposeVariable(e){this.disposeTensor(e),this.state.registeredVariables[e.name]!=null&&delete this.state.registeredVariables[e.name]}memory(){const e=this.backend.memory();return e.numTensors=this.state.numTensors,e.numDataBuffers=this.state.numDataBuffers,e.numBytes=this.state.numBytes,this.state.numStringTensors>0&&(e.unreliable=!0,e.reasons==null&&(e.reasons=[]),e.reasons.push("Memory usage by string tensors is approximate (2 bytes per character)")),e}async profile(e){this.state.profiling=!0;const t=this.state.numBytes,s=this.state.numTensors;this.state.activeProfile.kernels=[],this.state.activeProfile.result=await e(),this.state.profiling=!1,this.state.activeProfile.peakBytes=Math.max(...this.state.activeProfile.kernels.map(o=>o.totalBytesSnapshot)),this.state.activeProfile.newBytes=this.state.numBytes-t,this.state.activeProfile.newTensors=this.state.numTensors-s;for(const o of this.state.activeProfile.kernels)o.kernelTimeMs=await o.kernelTimeMs,o.extraInfo=await o.extraInfo;return this.state.activeProfile}isTapeOn(){return this.state.gradientDepth>0&&this.state.kernelDepth===0}addTapeNode(e,t,s,o,r,i){const a={id:this.state.nextTapeNodeId++,kernelName:e,inputs:t,outputs:s,saved:r},l=Ep(e);l!=null&&(o=l.gradFunc),o!=null&&(a.gradient=c=>(c=c.map((u,h)=>{if(u==null){const d=s[h],p=vt(d.size,d.dtype);return this.makeTensor(p,d.shape,d.dtype)}return u}),o(c.length>1?c:c[0],r,i))),this.state.activeTape.push(a)}keep(e){return e.kept=!0,e}startTape(){this.state.gradientDepth===0&&(this.state.activeTape=[]),this.state.gradientDepth++}endTape(){this.state.gradientDepth--}startScope(e){const t={track:[],name:"unnamed scope",id:this.state.nextScopeId++};e&&(t.name=e),this.state.scopeStack.push(t),this.state.activeScope=t}endScope(e){const t=dg(e),s=new Set(t.map(r=>r.id));for(let r=0;r<this.state.activeScope.track.length;r++){const i=this.state.activeScope.track[r];!i.kept&&!s.has(i.id)&&i.dispose()}const o=this.state.scopeStack.pop();this.state.activeScope=this.state.scopeStack.length===0?null:this.state.scopeStack[this.state.scopeStack.length-1],t.forEach(r=>{!r.kept&&r.scopeId===o.id&&this.track(r)})}gradients(e,t,s,o=!1){if(k(t.length>0,()=>"gradients() received an empty list of xs."),s!=null&&s.dtype!=="float32")throw new Error(`dy must have 'float32' dtype, but has '${s.dtype}'`);const r=this.scopedRun(()=>this.startTape(),()=>this.endTape(),()=>this.tidy("forward",e));k(r instanceof rt,()=>"The result y returned by f() must be a tensor.");const i=tC(this.state.activeTape,t,r);if(!o&&i.length===0&&t.length>0)throw new Error("Cannot compute gradient of y=f(x) with respect to x. Make sure that the f you passed encloses all operations that lead from x to y.");return this.tidy("backward",()=>{const a={};a[r.id]=s??cC(r.shape),nC(a,i,c=>this.tidy(c),uC);const l=t.map(c=>a[c.id]);return this.state.gradientDepth===0&&(this.state.activeTape.forEach(c=>{for(const u of c.saved)u.dispose()}),this.state.activeTape=null),{value:r,grads:l}})}customGrad(e){return k(Yc(e),()=>"The f passed in customGrad(f) must be a function."),(...t)=>{k(t.every(a=>a instanceof rt),()=>"The args passed in customGrad(f)(x1, x2,...) must all be tensors");let s;const o={};t.forEach((a,l)=>{o[l]=a});const r=(a,l)=>(s=e(...t,l),k(s.value instanceof rt,()=>"The function f passed in customGrad(f) must return an object where `obj.value` is a tensor"),k(Yc(s.gradFunc),()=>"The function f passed in customGrad(f) must return an object where `obj.gradFunc` is a function."),s.value),i=(a,l)=>{const c=s.gradFunc(a,l),u=Array.isArray(c)?c:[c];k(u.length===t.length,()=>"The function f passed in customGrad(f) must return an object where `obj.gradFunc` is a function that returns the same number of tensors as inputs passed to f(...)."),k(u.every(d=>d instanceof rt),()=>"The function f passed in customGrad(f) must return an object where `obj.gradFunc` is a function that returns a list of only tensors.");const h={};return u.forEach((d,p)=>{h[p]=()=>d}),h};return this.runKernelFunc({forwardFunc:r,backwardsFunc:i,inputs:o})}}readSync(e){return this.state.tensorInfo.get(e).backend.readSync(e)}read(e){return this.state.tensorInfo.get(e).backend.read(e)}readToGPU(e,t){return this.state.tensorInfo.get(e).backend.readToGPU(e,t)}async time(e){const t=Ot(),s=await this.backend.time(e);return s.wallMs=Ot()-t,s}track(e){return this.state.activeScope!=null&&(e.scopeId=this.state.activeScope.id,this.state.activeScope.track.push(e)),e}get registeredVariables(){return this.state.registeredVariables}reset(){this.pendingBackendInitId++,this.state.dispose(),this.ENV.reset(),this.state=new _p;for(const e in this.registry)this.disposeRegisteredKernels(e),this.registry[e].dispose(),delete this.registry[e];this.backendName=null,this.backendInstance=null,this.pendingBackendInit=null}}Ro.nextTensorId=0;Ro.nextVariableId=0;function cC(n){const e=Bu(q(n),"float32");return F.makeTensor(e,n,"float32")}function fg(){const n=Om();if(n._tfengine==null){const e=new Fw(n);n._tfengine=new Ro(e)}return Mw(n._tfengine.ENV),rC(()=>n._tfengine),n._tfengine}const F=fg();function uC(n,e){const t={a:n,b:e};return F.runKernel(Wo,t)}function hC(){return typeof navigator<"u"&&navigator!=null}function mg(n){if(n||hC()){if(n||(n=navigator),n.product==="ReactNative")return!0;const e=n.userAgent||n.vendor||(typeof window<"u"?window.opera:"");if(!e){const t=n;return t.userAgentData&&t.userAgentData.mobile}return/(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows ce|xda|xiino/i.test(e)||/1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|oo|s\-)|ai(ko|rn)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|\-m|r |s )|avan|be(ck|ll|nq)|bi(lb|rd)|bl(ac|az)|br(e|v)w|bumb|bw\-(n|u)|c55\/|capi|ccwa|cdm\-|cell|chtm|cldc|cmd\-|co(mp|nd)|craw|da(it|ll|ng)|dbte|dc\-s|devi|dica|dmob|do(c|p)o|ds(12|\-d)|el(49|ai)|em(l2|ul)|er(ic|k0)|esl8|ez([4-7]0|os|wa|ze)|fetc|fly(\-|_)|g1 u|g560|gene|gf\-5|g\-mo|go(\.w|od)|gr(ad|un)|haie|hcit|hd\-(m|p|t)|hei\-|hi(pt|ta)|hp( i|ip)|hs\-c|ht(c(\-| |_|a|g|p|s|t)|tp)|hu(aw|tc)|i\-(20|go|ma)|i230|iac( |\-|\/)|ibro|idea|ig01|ikom|im1k|inno|ipaq|iris|ja(t|v)a|jbro|jemu|jigs|kddi|keji|kgt( |\/)|klon|kpt |kwc\-|kyo(c|k)|le(no|xi)|lg( g|\/(k|l|u)|50|54|\-[a-w])|libw|lynx|m1\-w|m3ga|m50\/|ma(te|ui|xo)|mc(01|21|ca)|m\-cr|me(rc|ri)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|do|t(\-| |o|v)|zz)|mt(50|p1|v )|mwbp|mywa|n10[0-2]|n20[2-3]|n30(0|2)|n50(0|2|5)|n7(0(0|1)|10)|ne((c|m)\-|on|tf|wf|wg|wt)|nok(6|i)|nzph|o2im|op(ti|wv)|oran|owg1|p800|pan(a|d|t)|pdxg|pg(13|\-([1-8]|c))|phil|pire|pl(ay|uc)|pn\-2|po(ck|rt|se)|prox|psio|pt\-g|qa\-a|qc(07|12|21|32|60|\-[2-7]|i\-)|qtek|r380|r600|raks|rim9|ro(ve|zo)|s55\/|sa(ge|ma|mm|ms|ny|va)|sc(01|h\-|oo|p\-)|sdk\/|se(c(\-|0|1)|47|mc|nd|ri)|sgh\-|shar|sie(\-|m)|sk\-0|sl(45|id)|sm(al|ar|b3|it|t5)|so(ft|ny)|sp(01|h\-|v\-|v )|sy(01|mb)|t2(18|50)|t6(00|10|18)|ta(gt|lk)|tcl\-|tdg\-|tel(i|m)|tim\-|t\-mo|to(pl|sh)|ts(70|m\-|m3|m5)|tx\-9|up(\.b|g1|si)|utst|v400|v750|veri|vi(rg|te)|vk(40|5[0-3]|\-v)|vm40|voda|vulc|vx(52|53|60|61|70|80|81|83|85|98)|w3c(\-| )|webc|whit|wi(g |nc|nw)|wmlb|wonu|x700|yas\-|your|zeto|zte\-/i.test(e.substr(0,4))}return!1}function gg(){return typeof window<"u"&&window.document!=null||typeof WorkerGlobalScope<"u"}const Pt=W();Pt.registerFlag("DEBUG",()=>!1,n=>{n&&console.warn("Debugging mode is ON. The output of every math call will be downloaded to CPU and checked for NaNs. This significantly impacts performance.")});Pt.registerFlag("IS_BROWSER",()=>gg());Pt.registerFlag("IS_NODE",()=>typeof process<"u"&&typeof process.versions<"u"&&typeof process.versions.node<"u");Pt.registerFlag("IS_CHROME",()=>typeof navigator<"u"&&navigator!=null&&navigator.userAgent!=null&&/Chrome/.test(navigator.userAgent)&&/Google Inc/.test(navigator.vendor));Pt.registerFlag("IS_SAFARI",()=>typeof navigator<"u"&&navigator!=null&&navigator.userAgent!=null&&/Safari/.test(navigator.userAgent)&&/Apple/.test(navigator.vendor));Pt.registerFlag("PROD",()=>!1);Pt.registerFlag("TENSORLIKE_CHECK_SHAPE_CONSISTENCY",()=>Pt.getBool("DEBUG"));Pt.registerFlag("DEPRECATION_WARNINGS_ENABLED",()=>!0);Pt.registerFlag("IS_TEST",()=>!1);Pt.registerFlag("CHECK_COMPUTATION_FOR_ERRORS",()=>Pt.getBool("DEBUG"));Pt.registerFlag("WRAP_TO_IMAGEBITMAP",()=>!1);Pt.registerFlag("CANVAS2D_WILL_READ_FREQUENTLY_FOR_GPU",()=>!1);Pt.registerFlag("USE_SETTIMEOUTCUSTOM",()=>!1);function Si(n,e){let t=n;if(an(n))return e==="string"?[]:[n.length];if(ug(n)){const o=n.channels||"RGBA";return[n.height,n.width*o.length]}else if(hg(n))return[n.buffer.size/(e==null?4:va(e))];if(!Array.isArray(n))return[];const s=[];for(;Array.isArray(t)||an(t)&&e!=="string";)s.push(t.length),t=t[0];return Array.isArray(n)&&W().getBool("TENSORLIKE_CHECK_SHAPE_CONSISTENCY")&&xg(n,s,[]),s}function xg(n,e,t){if(t=t||[],!Array.isArray(n)&&!an(n)){k(e.length===0,()=>`Element arr[${t.join("][")}] is a primitive, but should be an array/TypedArray of ${e[0]} elements`);return}k(e.length>0,()=>`Element arr[${t.join("][")}] should be a primitive, but is an array of ${n.length} elements`),k(n.length===e[0],()=>`Element arr[${t.join("][")}] should have ${e[0]} elements, but has ${n.length} elements`);const s=e.slice(1);for(let o=0;o<n.length;++o)xg(n[o],s,t.concat(o))}function Lp(n,e,t,s){if(n!=="string_or_numeric"){if(n==null)throw new Error("Expected dtype cannot be null.");if(n!=="numeric"&&n!==e||n==="numeric"&&e==="string")throw new Error(`Argument '${t}' passed to '${s}' must be ${n} tensor, but got ${e} tensor`)}}function E(n,e,t,s="numeric"){if(n instanceof G())return Lp(s,n.dtype,e,t),n;let o=zo(n);if(o!=="string"&&["bool","int32","float32"].indexOf(s)>=0&&(o=s),Lp(s,o,e,t),n==null||!an(n)&&!Array.isArray(n)&&typeof n!="number"&&typeof n!="boolean"&&typeof n!="string"){const l=n==null?"null":n.constructor.name;throw new Error(`Argument '${e}' passed to '${t}' must be a Tensor or TensorLike, but got '${l}'`)}const r=Si(n,o);!an(n)&&!Array.isArray(n)&&(n=[n]);const a=o!=="string"?lo(n,o):Ks(n,[],!0);return F.makeTensor(a,r,o)}function bg(n,e,t,s="numeric"){if(!Array.isArray(n))throw new Error(`Argument ${e} passed to ${t} must be a \`Tensor[]\` or \`TensorLike[]\``);return n.map((r,i)=>E(r,`${e}[${i}]`,t,s))}const dC="__op";function L(n){const e=Object.keys(n);if(e.length!==1)throw new Error(`Please provide an object with a single key (operation name) mapping to a function. Got an object with ${e.length} keys.`);let t=e[0];const s=n[t];t.endsWith("_")&&(t=t.substring(0,t.length-1)),t=t+dC;const o=(...r)=>{F.startScope(t);try{const i=s(...r);return zu(i)&&console.error("Cannot return a Promise inside of tidy."),F.endScope(i),i}catch(i){throw F.endScope(null),i}};return Object.defineProperty(o,"name",{value:t,configurable:!0}),o}function pC(n,e){const t=E(n,"real","complex"),s=E(e,"imag","complex");Mu(t.shape,s.shape,`real and imag shapes, ${t.shape} and ${s.shape}, must match in call to tf.complex().`);const o={real:t,imag:s};return F.runKernel(Xu,o)}const Do=L({complex_:pC});function Ni(n,e,t,s){if(s==null)s=zo(n);else if(s==="complex64")throw new Error("Cannot construct a complex64 tensor directly. Please use tf.complex(real, imag).");if(hg(n)||ug(n)){if(s!=="float32"&&s!=="int32")throw new Error(`Creating tensor from GPU data only supports 'float32'|'int32' dtype, while the dtype is ${s}.`);return F.backend.createTensorFromGPUData(n,e||t,s)}if(!an(n)&&!Array.isArray(n)&&typeof n!="number"&&typeof n!="boolean"&&typeof n!="string")throw new Error("values passed to tensor(values) must be a number/boolean/string or an array of numbers/booleans/strings, or a TypedArray");if(e!=null){Qn(e);const o=q(e),r=q(t);k(o===r,()=>`Based on the provided shape, [${e}], the tensor should have ${o} values but has ${r}`);for(let i=0;i<t.length;++i){const a=t[i],l=i===t.length-1?a!==q(e.slice(i)):!0;k(t[i]===e[i]||!l,()=>`Error creating a new Tensor. Inferred shape (${t}) does not match the provided shape (${e}). `)}}return!an(n)&&!Array.isArray(n)&&(n=[n]),e=e||t,n=s!=="string"?lo(n,s):Ks(n,[],!0),F.makeTensor(n,e,s)}function yg(n,e,t){const s=Si(n,t);return Ni(n,e,s,t)}class Is{static join(e){return new Is(e).slice()}constructor(e){if(this.shards=[],this.previousShardIndex=0,e==null||(e instanceof Array||(e=[e]),e=e.map(s=>an(s)?s.buffer:s),e.length===0))return;this.bufferUniformSize=e[0].byteLength;let t=0;for(let s=0;s<e.length;s++){const o=e[s];s!==e.length-1&&o.byteLength!==this.bufferUniformSize&&(this.bufferUniformSize=void 0);const r=t+o.byteLength;this.shards.push({buffer:o,start:t,end:r}),t=r}this.shards.length===0&&(this.byteLength=0),this.byteLength=this.shards[this.shards.length-1].end}slice(e=0,t=this.byteLength){if(this.shards.length===0)return new ArrayBuffer(0);if(e=isNaN(Number(e))?0:e,t=isNaN(Number(t))?0:t,e=Math.max(0,e),t=Math.min(this.byteLength,t),t<=e)return new ArrayBuffer(0);const s=this.findShardForByte(e);if(s===-1)throw new Error(`Could not find start shard for byte ${e}`);const o=t-e,r=new ArrayBuffer(o),i=new Uint8Array(r);let a=0;for(let l=s;l<this.shards.length;l++){const c=this.shards[l],h=e+a-c.start,d=a,f=Math.min(t,c.end)-c.start,m=new Uint8Array(c.buffer,h,f-h);if(i.set(m,d),a+=m.length,t<c.end)break}return r}findShardForByte(e){if(this.shards.length===0||e<0||e>=this.byteLength)return-1;if(this.bufferUniformSize!=null)return this.previousShardIndex=Math.floor(e/this.bufferUniformSize),this.previousShardIndex;function t(o){return e<o.start?-1:e>=o.end?1:0}if(t(this.shards[this.previousShardIndex])===0)return this.previousShardIndex;const s=fC(this.shards,t);return s===-1?-1:(this.previousShardIndex=s,this.previousShardIndex)}}function fC(n,e){let t=0,s=n.length;for(;t<=s;){const o=Math.floor((s-t)/2)+t,r=e(n[o]);if(r===0)return o;r<0?s=o:t=o+1}return-1}function kn(){return F}function Mp(){return F.memory()}function V(n,e){return F.tidy(n,e)}function ve(n){dg(n).forEach(t=>t.dispose())}function Fn(n){return F.keep(n)}function wg(n,e,t=1){return F.registerBackend(n,e,t)}function mC(){return F.backend}const Pp=4;async function Bp(n,e){const t=[],s=[],o=Array.isArray(n)?n.map(i=>i.name):Object.keys(n);for(let i=0;i<o.length;++i){const a=o[i],l=Array.isArray(n)?n[i].tensor:n[a];if(l.dtype!=="float32"&&l.dtype!=="int32"&&l.dtype!=="bool"&&l.dtype!=="string"&&l.dtype!=="complex64")throw new Error(`Unsupported dtype in weight '${a}': ${l.dtype}`);const c={name:a,shape:l.shape,dtype:l.dtype};if(l.dtype==="string"){const u=new Promise(async h=>{const d=await l.bytes(),p=d.reduce((g,x)=>g+x.length,0)+Pp*d.length,f=new Uint8Array(p);let m=0;for(let g=0;g<d.length;g++){const x=d[g],b=new Uint8Array(new Uint32Array([x.length]).buffer);f.set(b,m),m+=Pp,f.set(x,m),m+=x.length}h(f)});s.push(u)}else s.push(l.data());e!=null&&(c.group=e),t.push(c)}const r=await Promise.all(s);return{data:gC(r),specs:t}}function gC(n){if(n===null)throw new Error(`Invalid input value: ${JSON.stringify(n)}`);let e=0;const t=[];n.forEach(r=>{if(e+=r.byteLength,t.push(r.byteLength===r.buffer.byteLength?r:new r.constructor(r)),!(r instanceof Float32Array||r instanceof Int32Array||r instanceof Uint8Array))throw new Error(`Unsupported TypedArray subtype: ${r.constructor.name}`)});const s=new Uint8Array(e);let o=0;return t.forEach(r=>{s.set(new Uint8Array(r.buffer),o),o+=r.byteLength}),s.buffer}const Rh=typeof Buffer<"u"&&(typeof Blob>"u"||typeof atob>"u"||typeof btoa>"u");function zp(n){return Rh?Buffer.byteLength(n,"utf8"):new Blob([n]).size}function xC(n){if(Rh)return Buffer.from(n).toString("base64");const e=new Uint8Array(n);let t="";for(let s=0,o=e.length;s<o;s++)t+=String.fromCharCode(e[s]);return btoa(t)}function bC(n){if(Rh){const s=Buffer.from(n,"base64");return s.buffer.slice(s.byteOffset,s.byteOffset+s.byteLength)}const e=atob(n),t=new Uint8Array(e.length);for(let s=0;s<e.length;++s)t.set([e.charCodeAt(s)],s);return t.buffer}function yC(n){return Is.join(n)}function Cg(n,e){const t={modelTopology:n.modelTopology,format:n.format,generatedBy:n.generatedBy,convertedBy:n.convertedBy,weightsManifest:e};return n.signature!=null&&(t.signature=n.signature),n.userDefinedMetadata!=null&&(t.userDefinedMetadata=n.userDefinedMetadata),n.modelInitializer!=null&&(t.modelInitializer=n.modelInitializer),n.initializerSignature!=null&&(t.initializerSignature=n.initializerSignature),n.trainingConfig!=null&&(t.trainingConfig=n.trainingConfig),t}function wC(n,e,t){const s={modelTopology:n.modelTopology,format:n.format,generatedBy:n.generatedBy,convertedBy:n.convertedBy};if(n.trainingConfig!=null&&(s.trainingConfig=n.trainingConfig),n.weightsManifest!=null){if(!e)throw new Error("modelJSON has weightsManifest but weightSpecs is null");if(!t)throw new Error("modelJSON has weightsManifest but weightData is null");s.weightSpecs=e,s.weightData=t}return n.signature!=null&&(s.signature=n.signature),n.userDefinedMetadata!=null&&(s.userDefinedMetadata=n.userDefinedMetadata),n.modelInitializer!=null&&(s.modelInitializer=n.modelInitializer),n.initializerSignature!=null&&(s.initializerSignature=n.initializerSignature),s}async function CC(n,e){let t,s;return n.weightsManifest!=null&&([t,s]=await e(n.weightsManifest)),wC(n,t,s)}function Ql(n){if(n.modelTopology instanceof ArrayBuffer)throw new Error("Expected JSON model topology, received ArrayBuffer.");return{dateSaved:new Date,modelTopologyType:"JSON",modelTopologyBytes:n.modelTopology==null?0:zp(JSON.stringify(n.modelTopology)),weightSpecsBytes:n.weightSpecs==null?0:zp(JSON.stringify(n.weightSpecs)),weightDataBytes:n.weightData==null?0:new Is(n.weightData).byteLength}}function Vp(n){const e=[];for(const t of n)e.push(...t.weights);return e}class dt{constructor(){this.saveRouters=[],this.loadRouters=[]}static getInstance(){return dt.instance==null&&(dt.instance=new dt),dt.instance}static registerSaveRouter(e){dt.getInstance().saveRouters.push(e)}static registerLoadRouter(e){dt.getInstance().loadRouters.push(e)}static getSaveHandlers(e){return dt.getHandlers(e,"save")}static getLoadHandlers(e,t){return dt.getHandlers(e,"load",t)}static getHandlers(e,t,s){const o=[];return(t==="load"?dt.getInstance().loadRouters:dt.getInstance().saveRouters).forEach(i=>{const a=i(e,s);a!==null&&o.push(a)}),o}}const $C=n=>dt.getSaveHandlers(n);const iu="tensorflowjs",au=1,Ws="models_store",cs="model_info_store";function $g(){if(!W().getBool("IS_BROWSER"))throw new Error("Failed to obtain IndexedDB factory because the current environmentis not a web browser.");const n=typeof window>"u"?self:window,e=n.indexedDB||n.mozIndexedDB||n.webkitIndexedDB||n.msIndexedDB||n.shimIndexedDB;if(e==null)throw new Error("The current browser does not appear to support IndexedDB.");return e}function lu(n){const e=n.result;e.createObjectStore(Ws,{keyPath:"modelPath"}),e.createObjectStore(cs,{keyPath:"modelPath"})}class Xs{constructor(e){if(this.indexedDB=$g(),e==null||!e)throw new Error("For IndexedDB, modelPath must not be null, undefined or empty.");this.modelPath=e}async save(e){if(e.modelTopology instanceof ArrayBuffer)throw new Error("BrowserLocalStorage.save() does not support saving model topology in binary formats yet.");return this.databaseAction(this.modelPath,e)}async load(){return this.databaseAction(this.modelPath)}databaseAction(e,t){return new Promise((s,o)=>{const r=this.indexedDB.open(iu,au);r.onupgradeneeded=()=>lu(r),r.onsuccess=()=>{const i=r.result;if(t==null){const a=i.transaction(Ws,"readonly"),c=a.objectStore(Ws).get(this.modelPath);c.onsuccess=()=>{if(c.result==null)return i.close(),o(new Error(`Cannot find model with path '${this.modelPath}' in IndexedDB.`));s(c.result.modelArtifacts)},c.onerror=u=>(i.close(),o(c.error)),a.oncomplete=()=>i.close()}else{t.weightData=Is.join(t.weightData);const a=Ql(t),l=i.transaction(cs,"readwrite");let c=l.objectStore(cs),u;try{u=c.put({modelPath:this.modelPath,modelArtifactsInfo:a})}catch(d){return o(d)}let h;u.onsuccess=()=>{h=i.transaction(Ws,"readwrite");const d=h.objectStore(Ws);let p;try{p=d.put({modelPath:this.modelPath,modelArtifacts:t,modelArtifactsInfo:a})}catch(f){return o(f)}p.onsuccess=()=>s({modelArtifactsInfo:a}),p.onerror=f=>{c=l.objectStore(cs);const m=c.delete(this.modelPath);m.onsuccess=()=>(i.close(),o(p.error)),m.onerror=g=>(i.close(),o(p.error))}},u.onerror=d=>(i.close(),o(u.error)),l.oncomplete=()=>{h==null?i.close():h.oncomplete=()=>i.close()}}},r.onerror=i=>o(r.error)})}}Xs.URL_SCHEME="indexeddb://";const vg=n=>W().getBool("IS_BROWSER")&&!Array.isArray(n)&&n.startsWith(Xs.URL_SCHEME)?vC(n.slice(Xs.URL_SCHEME.length)):null;dt.registerSaveRouter(vg);dt.registerLoadRouter(vg);function vC(n){return new Xs(n)}function IC(n){return n.startsWith(Xs.URL_SCHEME)?n.slice(Xs.URL_SCHEME.length):n}class kC{constructor(){this.indexedDB=$g()}async listModels(){return new Promise((e,t)=>{const s=this.indexedDB.open(iu,au);s.onupgradeneeded=()=>lu(s),s.onsuccess=()=>{const o=s.result,r=o.transaction(cs,"readonly"),a=r.objectStore(cs).getAll();a.onsuccess=()=>{const l={};for(const c of a.result)l[c.modelPath]=c.modelArtifactsInfo;e(l)},a.onerror=l=>(o.close(),t(a.error)),r.oncomplete=()=>o.close()},s.onerror=o=>t(s.error)})}async removeModel(e){return e=IC(e),new Promise((t,s)=>{const o=this.indexedDB.open(iu,au);o.onupgradeneeded=()=>lu(o),o.onsuccess=()=>{const r=o.result,i=r.transaction(cs,"readwrite"),a=i.objectStore(cs),l=a.get(e);let c;l.onsuccess=()=>{if(l.result==null)return r.close(),s(new Error(`Cannot find model with path '${e}' in IndexedDB.`));{const u=a.delete(e),h=()=>{c=r.transaction(Ws,"readwrite");const p=c.objectStore(Ws).delete(e);p.onsuccess=()=>t(l.result.modelArtifactsInfo),p.onerror=f=>s(l.error)};u.onsuccess=h,u.onerror=d=>(h(),r.close(),s(l.error))}},l.onerror=u=>(r.close(),s(l.error)),i.oncomplete=()=>{c==null?r.close():c.oncomplete=()=>r.close()}},o.onerror=r=>s(o.error)})}}const jn="/",vo="tensorflowjs_models",Ig="info",SC="model_topology",NC="weight_specs",TC="weight_data",EC="model_metadata";function kg(n){return{info:[vo,n,Ig].join(jn),topology:[vo,n,SC].join(jn),weightSpecs:[vo,n,NC].join(jn),weightData:[vo,n,TC].join(jn),modelMetadata:[vo,n,EC].join(jn)}}function Sg(n){for(const e of Object.values(n))window.localStorage.removeItem(e)}function RC(n){const e=n.split(jn);if(e.length<3)throw new Error(`Invalid key format: ${n}`);return e.slice(1,e.length-1).join(jn)}function DC(n){return n.startsWith(Ys.URL_SCHEME)?n.slice(Ys.URL_SCHEME.length):n}class Ys{constructor(e){if(!W().getBool("IS_BROWSER")||typeof window>"u"||typeof window.localStorage>"u")throw new Error("The current environment does not support local storage.");if(this.LS=window.localStorage,e==null||!e)throw new Error("For local storage, modelPath must not be null, undefined or empty.");this.modelPath=e,this.keys=kg(this.modelPath)}async save(e){if(e.modelTopology instanceof ArrayBuffer)throw new Error("BrowserLocalStorage.save() does not support saving model topology in binary formats yet.");{const t=JSON.stringify(e.modelTopology),s=JSON.stringify(e.weightSpecs),o=Ql(e),r=Is.join(e.weightData);try{this.LS.setItem(this.keys.info,JSON.stringify(o)),this.LS.setItem(this.keys.topology,t),this.LS.setItem(this.keys.weightSpecs,s),this.LS.setItem(this.keys.weightData,xC(r));const i={format:e.format,generatedBy:e.generatedBy,convertedBy:e.convertedBy,signature:e.signature!=null?e.signature:void 0,userDefinedMetadata:e.userDefinedMetadata!=null?e.userDefinedMetadata:void 0,modelInitializer:e.modelInitializer!=null?e.modelInitializer:void 0,initializerSignature:e.initializerSignature!=null?e.initializerSignature:void 0,trainingConfig:e.trainingConfig!=null?e.trainingConfig:void 0};return this.LS.setItem(this.keys.modelMetadata,JSON.stringify(i)),{modelArtifactsInfo:o}}catch{throw Sg(this.keys),new Error(`Failed to save model '${this.modelPath}' to local storage: size quota being exceeded is a possible cause of this failure: modelTopologyBytes=${o.modelTopologyBytes}, weightSpecsBytes=${o.weightSpecsBytes}, weightDataBytes=${o.weightDataBytes}.`)}}}async load(){const e=JSON.parse(this.LS.getItem(this.keys.info));if(e==null)throw new Error(`In local storage, there is no model with name '${this.modelPath}'`);if(e.modelTopologyType!=="JSON")throw new Error("BrowserLocalStorage does not support loading non-JSON model topology yet.");const t={},s=JSON.parse(this.LS.getItem(this.keys.topology));if(s==null)throw new Error(`In local storage, the topology of model '${this.modelPath}' is missing.`);t.modelTopology=s;const o=JSON.parse(this.LS.getItem(this.keys.weightSpecs));if(o==null)throw new Error(`In local storage, the weight specs of model '${this.modelPath}' are missing.`);t.weightSpecs=o;const r=this.LS.getItem(this.keys.modelMetadata);if(r!=null){const a=JSON.parse(r);t.format=a.format,t.generatedBy=a.generatedBy,t.convertedBy=a.convertedBy,a.signature!=null&&(t.signature=a.signature),a.userDefinedMetadata!=null&&(t.userDefinedMetadata=a.userDefinedMetadata),a.modelInitializer!=null&&(t.modelInitializer=a.modelInitializer),a.initializerSignature!=null&&(t.initializerSignature=a.initializerSignature),a.trainingConfig!=null&&(t.trainingConfig=a.trainingConfig)}const i=this.LS.getItem(this.keys.weightData);if(i==null)throw new Error(`In local storage, the binary weight values of model '${this.modelPath}' are missing.`);return t.weightData=bC(i),t}}Ys.URL_SCHEME="localstorage://";const Ng=n=>W().getBool("IS_BROWSER")&&!Array.isArray(n)&&n.startsWith(Ys.URL_SCHEME)?AC(n.slice(Ys.URL_SCHEME.length)):null;dt.registerSaveRouter(Ng);dt.registerLoadRouter(Ng);function AC(n){return new Ys(n)}class FC{constructor(){k(W().getBool("IS_BROWSER"),()=>"Current environment is not a web browser"),k(typeof window>"u"||typeof window.localStorage<"u",()=>"Current browser does not appear to support localStorage"),this.LS=window.localStorage}async listModels(){const e={},t=vo+jn,s=jn+Ig;for(let o=0;o<this.LS.length;++o){const r=this.LS.key(o);if(r.startsWith(t)&&r.endsWith(s)){const i=RC(r);e[i]=JSON.parse(this.LS.getItem(r))}}return e}async removeModel(e){e=DC(e);const t=kg(e);if(this.LS.getItem(t.info)==null)throw new Error(`Cannot find model at path '${e}'`);const s=JSON.parse(this.LS.getItem(t.info));return Sg(t),s}}const Wp="://";class Sn{constructor(){this.managers={}}static getInstance(){return Sn.instance==null&&(Sn.instance=new Sn),Sn.instance}static registerManager(e,t){k(e!=null,()=>"scheme must not be undefined or null."),e.endsWith(Wp)&&(e=e.slice(0,e.indexOf(Wp))),k(e.length>0,()=>"scheme must not be an empty string.");const s=Sn.getInstance();k(s.managers[e]==null,()=>`A model store manager is already registered for scheme '${e}'.`),s.managers[e]=t}static getManager(e){const t=Sn.getInstance().managers[e];if(t==null)throw new Error(`Cannot find model manager for scheme '${e}'`);return t}static getSchemes(){return Object.keys(Sn.getInstance().managers)}}class OC{constructor(){this.messageName="setTimeoutCustom",this.functionRefs=[],this.handledMessageCount=0,this.hasEventListener=!1}fetch(e,t){return fetch(e,t)}now(){return performance.now()}encode(e,t){if(t!=="utf-8"&&t!=="utf8")throw new Error(`Browser's encoder only supports utf-8, but got ${t}`);return this.textEncoder==null&&(this.textEncoder=new TextEncoder),this.textEncoder.encode(e)}decode(e,t){return new TextDecoder(t).decode(e)}setTimeoutCustom(e,t){if(typeof window>"u"||!W().getBool("USE_SETTIMEOUTCUSTOM")){setTimeout(e,t);return}this.functionRefs.push(e),setTimeout(()=>{window.postMessage({name:this.messageName,index:this.functionRefs.length-1},"*")},t),this.hasEventListener||(this.hasEventListener=!0,window.addEventListener("message",s=>{if(s.source===window&&s.data.name===this.messageName){s.stopPropagation();const o=this.functionRefs[s.data.index];o(),this.handledMessageCount++,this.handledMessageCount===this.functionRefs.length&&(this.functionRefs=[],this.handledMessageCount=0)}},!0))}isTypedArray(e){return og(e)}}if(W().get("IS_BROWSER")){W().setPlatform("browser",new OC);try{Sn.registerManager(Ys.URL_SCHEME,new FC)}catch{}try{Sn.registerManager(Xs.URL_SCHEME,new kC)}catch{}}const _C={importFetch:()=>require("node-fetch")};let Dc;class LC{constructor(){this.util=require("util"),this.textEncoder=new this.util.TextEncoder}fetch(e,t){return W().global.fetch!=null?W().global.fetch(e,t):(Dc==null&&(Dc=_C.importFetch()),Dc(e,t))}now(){const e=process.hrtime();return e[0]*1e3+e[1]/1e6}encode(e,t){if(t!=="utf-8"&&t!=="utf8")throw new Error(`Node built-in encoder only supports utf-8, but got ${t}`);return this.textEncoder.encode(e)}decode(e,t){return e.length===0?"":new this.util.TextDecoder(t).decode(e)}isTypedArray(e){return this.util.types.isFloat32Array(e)||this.util.types.isInt32Array(e)||this.util.types.isUint8Array(e)||this.util.types.isUint8ClampedArray(e)}}W().get("IS_NODE")&&!W().get("IS_BROWSER")&&W().setPlatform("node",new LC);function we(n,e="float32",t){return e=e||"float32",Qn(n),new bt(n,e,t)}function MC(n,e){const t=E(n,"x","cast");if(!Ew(e))throw new Error(`Failed to cast to unknown dtype ${e}`);if(e==="string"&&t.dtype!=="string"||e!=="string"&&t.dtype==="string")throw new Error("Only strings can be casted to strings");const s={x:t},o={dtype:e};return F.runKernel(Pr,s,o)}const oe=L({cast_:MC});function PC(n){const t={x:E(n,"x","clone","string_or_numeric")};return F.runKernel(Zr,t)}const Gs=L({clone_:PC});function BC(n,e=!1){console.log(n.toString(e))}fg();const zC={buffer:we,cast:oe,clone:Gs,print:BC};iC(zC);function VC(n,e){let t=E(n,"a","add"),s=E(e,"b","add");[t,s]=Je(t,s);const o={a:t,b:s};return F.runKernel(Wo,o)}const Q=L({add_:VC});function WC(n,e){let t=E(n,"a","floorDiv"),s=E(e,"b","floorDiv");[t,s]=Je(t,s);const o={a:t,b:s};return F.runKernel(Xr,o)}const Tg=L({floorDiv_:WC});function UC(n,e){let t=E(n,"a","div"),s=E(e,"b","div");if([t,s]=Je(t,s),t.dtype==="int32"&&s.dtype==="int32")return Tg(t,s);const o={a:t,b:s},r={};return F.runKernel(Ur,o,r)}const he=L({div_:UC});function GC(n,e){let t=E(n,"a","mul"),s=E(e,"b","mul");[t,s]=Je(t,s);const o={a:t,b:s};return F.runKernel(ii,o)}const A=L({mul_:GC});function HC(n){const e=E(n,"x","abs");if(e.dtype==="complex64"){const t={x:e};return F.runKernel(rl,t)}else{const t={x:e};return F.runKernel(Ja,t)}}const Tt=L({abs_:HC});function jC(n){const t={x:E(n,"x","acos")};return F.runKernel(Dr,t)}const qC=L({acos_:jC});function KC(n){const t={x:E(n,"x","acosh")};return F.runKernel(Ar,t)}const XC=L({acosh_:KC});function YC(n,e=null,t=!1){const o={x:E(n,"x","all","bool")},r={axis:e,keepDims:t};return F.runKernel(Uu,o,r)}const Eg=L({all_:YC});function ZC(n,e=null,t=!1){const o={x:E(n,"x","any","bool")},r={axis:e,keepDims:t};return F.runKernel(Gu,o,r)}const cu=L({any_:ZC});function JC(n,e=0){const s={x:E(n,"x","argMax")},o={axis:e};return F.runKernel(Qa,s,o)}const xr=L({argMax_:JC});function QC(n,e=0){const s={x:E(n,"x","argMin")},o={axis:e};return F.runKernel(el,s,o)}const e$=L({argMin_:QC});function t$(n){const t={x:E(n,"x","asin")};return F.runKernel(Fr,t)}const n$=L({asin_:t$});function s$(n){const t={x:E(n,"x","asinh")};return F.runKernel(Or,t)}const o$=L({asinh_:s$});function r$(n){const t={x:E(n,"x","atan")};return F.runKernel(_r,t)}const i$=L({atan_:r$});function a$(n,e){let t=E(n,"a","atan2"),s=E(e,"b","atan2");[t,s]=Je(t,s);const o={a:t,b:s};return F.runKernel(Mr,o)}const l$=L({atan2_:a$});function c$(n){const t={x:E(n,"x","atanh")};return F.runKernel(Lr,t)}const u$=L({atanh_:c$});function Ti(n,e,t,s,o="NHWC",r){const i=n[3],a=[...e,i],l=ts(o);return yt(n,a,t,r,s,null,null,l)}function cn(n,e,t,s,o,r,i="channelsLast"){const[a,l]=br(e);let c;if(i==="channelsLast")c=[a,l,n[3],n[3]];else if(i==="channelsFirst")c=[a,l,n[1],n[1]];else throw new Error(`Unknown dataFormat ${i}`);return yt(n,c,t,s,o,r,!1,i)}function es(n,e,t,s,o,r,i="NDHWC"){const[a,l,c]=uu(e);let u,h;if(i==="NDHWC")h="channelsLast",u=[a,l,c,n[4],n[4]];else if(i==="NCDHW")h="channelsFirst",u=[a,l,c,n[1],n[1]];else throw new Error(`Unknown dataFormat ${i}`);return ks(n,u,t,s,o,!1,h,r)}function yt(n,e,t,s,o,r,i=!1,a="channelsLast"){let[l,c,u,h]=[-1,-1,-1,-1];if(a==="channelsLast")[l,c,u,h]=n;else if(a==="channelsFirst")[l,h,c,u]=n;else throw new Error(`Unknown dataFormat ${a}`);const[d,p,,f]=e,[m,g]=br(t),[x,b]=br(s),w=So(d,x),y=So(p,b),{padInfo:C,outHeight:v,outWidth:N}=p$(o,c,u,m,g,w,y,r,a),T=i?f*h:f;let S;return a==="channelsFirst"?S=[l,T,v,N]:a==="channelsLast"&&(S=[l,v,N,T]),{batchSize:l,dataFormat:a,inHeight:c,inWidth:u,inChannels:h,outHeight:v,outWidth:N,outChannels:T,padInfo:C,strideHeight:m,strideWidth:g,filterHeight:d,filterWidth:p,effectiveFilterHeight:w,effectiveFilterWidth:y,dilationHeight:x,dilationWidth:b,inShape:n,outShape:S,filterShape:e}}function ks(n,e,t,s,o,r=!1,i="channelsLast",a){let[l,c,u,h,d]=[-1,-1,-1,-1,-1];if(i==="channelsLast")[l,c,u,h,d]=n;else if(i==="channelsFirst")[l,d,c,u,h]=n;else throw new Error(`Unknown dataFormat ${i}`);const[p,f,m,,g]=e,[x,b,w]=uu(t),[y,C,v]=uu(s),N=So(p,y),T=So(f,C),S=So(m,v),{padInfo:I,outDepth:$,outHeight:R,outWidth:O}=f$(o,c,u,h,x,b,w,N,T,S,a),P=r?g*d:g;let M;return i==="channelsFirst"?M=[l,P,$,R,O]:i==="channelsLast"&&(M=[l,$,R,O,P]),{batchSize:l,dataFormat:i,inDepth:c,inHeight:u,inWidth:h,inChannels:d,outDepth:$,outHeight:R,outWidth:O,outChannels:P,padInfo:I,strideDepth:x,strideHeight:b,strideWidth:w,filterDepth:p,filterHeight:f,filterWidth:m,effectiveFilterDepth:N,effectiveFilterHeight:T,effectiveFilterWidth:S,dilationDepth:y,dilationHeight:C,dilationWidth:v,inShape:n,outShape:M,filterShape:e}}function h$(n,e,t,s,o){s==null&&(s=Dh(n,e,t));const r=n[0],i=n[1],a=yr((r-e+2*s)/t+1,o),l=yr((i-e+2*s)/t+1,o);return[a,l]}function d$(n,e,t,s,o,r){o==null&&(o=Dh(n,e[0],s[0]));const i=[0,0,0,t];for(let a=0;a<3;a++)n[a]+2*o>=e[a]&&(i[a]=yr((n[a]-e[a]+2*o)/s[a]+1,r));return i}function Dh(n,e,t,s=1){const o=So(e,s);return Math.floor((n[0]*(t-1)-t+o)/2)}function br(n){return typeof n=="number"?[n,n,n]:n.length===2?[n[0],n[1],1]:n}function uu(n){return typeof n=="number"?[n,n,n]:n}function So(n,e){return e<=1?n:n+(n-1)*(e-1)}function p$(n,e,t,s,o,r,i,a,l){let c,u,h;if(typeof n=="number"){c={top:n,bottom:n,left:n,right:n,type:n===0?"VALID":"NUMBER"};const p=h$([e,t],r,s,n,a);u=p[0],h=p[1]}else if(n==="same"){u=Math.ceil(e/s),h=Math.ceil(t/o);const d=Math.max(0,(u-1)*s+r-e),p=Math.max(0,(h-1)*o+i-t),f=Math.floor(d/2),m=d-f,g=Math.floor(p/2),x=p-g;c={top:f,bottom:m,left:g,right:x,type:"SAME"}}else if(n==="valid")c={top:0,bottom:0,left:0,right:0,type:"VALID"},u=Math.ceil((e-r+1)/s),h=Math.ceil((t-i+1)/o);else if(typeof n=="object"){const d=l==="channelsLast"?n[1][0]:n[2][0],p=l==="channelsLast"?n[1][1]:n[2][1],f=l==="channelsLast"?n[2][0]:n[3][0],m=l==="channelsLast"?n[2][1]:n[3][1];c={top:d,bottom:p,left:f,right:m,type:d===0&&p===0&&f===0&&m===0?"VALID":"EXPLICIT"},u=yr((e-r+d+p)/s+1,a),h=yr((t-i+f+m)/o+1,a)}else throw Error(`Unknown padding parameter: ${n}`);return{padInfo:c,outHeight:u,outWidth:h}}function f$(n,e,t,s,o,r,i,a,l,c,u){let h,d,p,f;if(n==="valid"&&(n=0),typeof n=="number"){h={top:n,bottom:n,left:n,right:n,front:n,back:n,type:n===0?"VALID":"NUMBER"};const g=d$([e,t,s,1],[a,l,c],1,[o,r,i],n,u);d=g[0],p=g[1],f=g[2]}else if(n==="same"){d=Math.ceil(e/o),p=Math.ceil(t/r),f=Math.ceil(s/i);const m=(d-1)*o+a-e,g=(p-1)*r+l-t,x=(f-1)*i+c-s,b=Math.floor(m/2),w=m-b,y=Math.floor(g/2),C=g-y,v=Math.floor(x/2),N=x-v;h={top:y,bottom:C,left:v,right:N,front:b,back:w,type:"SAME"}}else throw Error(`Unknown padding parameter: ${n}`);return{padInfo:h,outDepth:d,outHeight:p,outWidth:f}}function yr(n,e){if(!e)return Math.trunc(n);switch(e){case"round":return Math.round(n);case"ceil":return Math.ceil(n);case"floor":return Math.floor(n);default:throw new Error(`Unknown roundingMode ${e}`)}}function Zs(n){const[e,t,s]=br(n);return e===1&&t===1&&s===1}function kt(n,e){return Zs(n)||Zs(e)}function Js(n){return br(n).every(e=>e>0)}function ts(n){if(n==="NHWC")return"channelsLast";if(n==="NCHW")return"channelsFirst";throw new Error(`Unknown dataFormat ${n}`)}function zt(n,e,t){if(t!=null){if(typeof e=="string")throw Error(`Error in ${n}: pad must be an integer when using dimRoundingMode ${t} but got pad ${e}.`);if(typeof e=="number")k(Eo(e),()=>`Error in ${n}: pad must be an integer when using dimRoundingMode ${t} but got pad ${e}.`);else if(typeof e=="object")e.forEach(s=>{s.forEach(o=>{k(Eo(o),()=>`Error in ${n}: pad must be an integer when using dimRoundingMode ${t} but got pad ${o}.`)})});else throw Error(`Error in ${n}: Unknown padding parameter: ${e}`)}}function m$(n,e){const s={x:E(n,"x","reshape","string_or_numeric")},o={shape:e};return F.runKernel(Bl,s,o)}const _=L({reshape_:m$});function g$(n,e,t,s,o){const r=E(n,"x","avgPool","float32"),i=1;k(kt(t,i),()=>`Error in avgPool: Either strides or dilations must be 1. Got strides ${t} and dilations '${i}'`);let a=r,l=!1;r.rank===3&&(l=!0,a=_(r,[1,r.shape[0],r.shape[1],r.shape[2]])),k(a.rank===4,()=>`Error in avgPool: x must be rank 4 but got rank ${a.rank}.`),zt("avgPool",s,o);const c={x:a},u={filterSize:e,strides:t,pad:s,dimRoundingMode:o};let h=F.runKernel(tl,c,u);return h=oe(h,r.dtype),l?_(h,[h.shape[1],h.shape[2],h.shape[3]]):h}const Ah=L({avgPool_:g$});function x$(n,e,t,s,o,r="NDHWC"){const i=E(n,"x","avgPool3d","float32");let a=i,l=!1;i.rank===4&&(l=!0,a=_(i,[1,i.shape[0],i.shape[1],i.shape[2],i.shape[3]])),k(a.rank===5,()=>`Error in avgPool3d: x must be rank 5 but got rank ${a.rank}.`),k(r==="NDHWC",()=>`Error in avgPool3d: Only NDHWC is currently supported, but got dataFormat of ${r}`),k(typeof t=="number"&&t>0||Array.isArray(t)&&t[0]>0&&t[1]>0&&t[2]>0,()=>`Error in avgPool3d: Stride must be > 0, but got '${t}'`),zt("avgPool3d",s,o);const c={x:a},u={filterSize:e,strides:t,pad:s,dimRoundingMode:o,dataFormat:r};let h=F.runKernel(nl,c,u);return h=oe(h,a.dtype),l?_(h,[h.shape[1],h.shape[2],h.shape[3],h.shape[4]]):h}const b$=L({avgPool3d_:x$});function y$(n,e=0){k(n.length>=1,()=>"Pass at least one tensor to concat");const t=bg(n,"tensors","concat","string_or_numeric");if(t[0].dtype==="complex64"&&t.forEach(r=>{if(r.dtype!=="complex64")throw new Error(`Cannot concatenate complex64 tensors with a tensor
          with dtype ${r.dtype}. `)}),t.length===1)return Gs(t[0]);const s=t,o={axis:e};return F.runKernel(il,s,o)}const Mt=L({concat_:y$});function w$(n,e,t=!1,s=!1){let o=E(n,"a","matMul"),r=E(e,"b","matMul");[o,r]=Je(o,r);const i={a:o,b:r},a={transposeA:t,transposeB:s};return F.runKernel(sl,i,a)}const Te=L({matMul_:w$});function C$(n){const t={x:E(n,"x","sigmoid","float32")};return F.runKernel(xi,t)}const Uo=L({sigmoid_:C$});function $$(n,e,t){const s=E(n,"x","slice","string_or_numeric");if(s.rank===0)throw new Error("Slicing scalar is not possible");const o={x:s},r={begin:e,size:t};return F.runKernel(Gl,o,r)}const ze=L({slice_:$$});function v$(n){const t={x:E(n,"x","tanh","float32")};return F.runKernel(vi,t)}const ec=L({tanh_:v$});function I$(n,e,t){const s=E(n,"x","batchToSpaceND"),o=e.reduce((a,l)=>a*l);k(s.rank>=1+e.length,()=>`input rank is ${s.rank} but should be > than blockShape.length ${e.length}`),k(t.length===e.length,()=>`crops.length is ${t.length} but should be equal to blockShape.length  ${e.length}`),k(s.shape[0]%o===0,()=>`input tensor batch is ${s.shape[0]} but is not divisible by the product of the elements of blockShape ${e.join(" * ")} === ${o}`);const r={x:s},i={blockShape:e,crops:t};return F.runKernel(ol,r,i)}const Fh=L({batchToSpaceND_:I$});function k$(n){let e;return n.rank===0||n.rank===1?e=_(n,[1,1,1,n.size]):n.rank===2?e=_(n,[1,1,n.shape[0],n.shape[1]]):n.rank===3?e=_(n,[1,n.shape[0],n.shape[1],n.shape[2]]):e=n,e}function S$(n,e,t,s,o,r){r==null&&(r=.001);const i=E(n,"x","batchNorm"),a=E(e,"mean","batchNorm"),l=E(t,"variance","batchNorm");let c;o!=null&&(c=E(o,"scale","batchNorm"));let u;s!=null&&(u=E(s,"offset","batchNorm")),k(a.rank===l.rank,()=>"Batch normalization gradient requires mean and variance to have equal ranks."),k(u==null||a.rank===u.rank,()=>"Batch normalization gradient requires mean and offset to have equal ranks."),k(c==null||a.rank===c.rank,()=>"Batch normalization gradient requires mean and scale to have equal ranks.");const d={x:k$(i),scale:c,offset:u,mean:a,variance:l},p={varianceEpsilon:r},f=F.runKernel(ml,d,p);return _(f,i.shape)}const tc=L({batchNorm_:S$});function N$(n,e,t,s,o,r){const i=E(n,"x","batchNorm"),a=E(e,"mean","batchNorm"),l=E(t,"variance","batchNorm");let c;o!=null&&(c=E(o,"scale","batchNorm"));let u;return s!=null&&(u=E(s,"offset","batchNorm")),k(i.rank===2,()=>`Error in batchNorm2D: x must be rank 2 but got rank ${i.rank}.`),k(a.rank===2||a.rank===1,()=>`Error in batchNorm2D: mean must be rank 2 or rank 1 but got rank ${a.rank}.`),k(l.rank===2||l.rank===1,()=>`Error in batchNorm2D: variance must be rank 2 or rank 1 but got rank ${l.rank}.`),c!=null&&k(c.rank===2||c.rank===1,()=>`Error in batchNorm2D: scale must be rank 2 or rank 1 but got rank ${c.rank}.`),u!=null&&k(u.rank===2||u.rank===1,()=>`Error in batchNorm2D: offset must be rank 2 or rank 1 but got rank ${u.rank}.`),tc(i,a,l,u,c,r)}const T$=L({batchNorm2d_:N$});function E$(n,e,t,s,o,r){const i=E(n,"x","batchNorm"),a=E(e,"mean","batchNorm"),l=E(t,"variance","batchNorm");let c;o!=null&&(c=E(o,"scale","batchNorm"));let u;return s!=null&&(u=E(s,"offset","batchNorm")),k(i.rank===3,()=>`Error in batchNorm3D: x must be rank 3 but got rank ${i.rank}.`),k(a.rank===3||a.rank===1,()=>`Error in batchNorm3D: mean must be rank 3 or rank 1 but got rank ${a.rank}.`),k(l.rank===3||l.rank===1,()=>`Error in batchNorm3D: variance must be rank 3 or rank 1 but got rank ${l.rank}.`),c!=null&&k(c.rank===3||c.rank===1,()=>`Error in batchNorm3D: scale must be rank 3 or rank 1 but got rank ${c.rank}.`),u!=null&&k(u.rank===3||u.rank===1,()=>`Error in batchNorm3D: offset must be rank 3 or rank 1 but got rank ${u.rank}.`),tc(i,a,l,u,c,r)}const R$=L({batchNorm3d_:E$});function D$(n,e,t,s,o,r){const i=E(n,"x","batchNorm"),a=E(e,"mean","batchNorm"),l=E(t,"variance","batchNorm");let c;o!=null&&(c=E(o,"scale","batchNorm"));let u;return s!=null&&(u=E(s,"offset","batchNorm")),k(i.rank===4,()=>`Error in batchNorm4D: x must be rank 4 but got rank ${i.rank}.`),k(a.rank===4||a.rank===1,()=>`Error in batchNorm4D: mean must be rank 4 or rank 1 but got rank ${a.rank}.`),k(l.rank===4||l.rank===1,()=>`Error in batchNorm4D: variance must be rank 4 or rank 1 but got rank ${l.rank}.`),c!=null&&k(c.rank===4||c.rank===1,()=>`Error in batchNorm4D: scale must be rank 4 or rank 1 but got rank ${c.rank}.`),u!=null&&k(u.rank===4||u.rank===1,()=>`Error in batchNorm4D: offset must be rank 4 or rank 1 but got rank ${u.rank}.`),tc(i,a,l,u,c,r)}const A$=L({batchNorm4d_:D$});function F$(n,e,t){const s=E(n,"x","bincount"),o=E(e,"weights","bincount");k(s.dtype==="int32",()=>`Error in bincount: input dtype must be int32, but got ${s.dtype}`),k(t>=0,()=>`size must be non-negative, but got ${t}.`),k(o.size===s.size||o.size===0,()=>`Error in bincount: weights must have the same size as input or0-length, but got input shape: ${s.shape}, weights shape: ${o.shape}.`);const r={x:s,weights:o},i={size:t};return F.runKernel(qu,r,i)}const O$=L({bincount_:F$});function _$(n,e){let t=E(n,"broadcastTo","x");const s=t.shape;if(Qn(e),e.length<t.rank)throw new Error(`broadcastTo(): shape.length=${e.length} < input.rank=${t.rank}.`);if(e.length>t.rank){const c=t.shape.slice();for(;c.length<e.length;)c.unshift(1);t=_(t,c)}const o=t.shape,r=Array.from(e);for(let c=e.length-1;c>=0;c--)if(o[c]===e[c])r[c]=1;else if(t.shape[c]!==1)throw new Error(`broadcastTo(): [${s}] cannot be broadcast to [${e}].`);if(r.map((c,u)=>c>1?u:-1).filter(c=>c>=0).length===0)return Gs(t);const a={x:t},l={reps:r};return F.runKernel(Ii,a,l)}const pr=L({broadcastTo_:_$});function L$(n){const t={x:E(n,"x","ceil","float32")};return F.runKernel(Br,t)}const M$=L({ceil_:L$});function nc(n,e,t){Qn(n),t=t||zo(e);const s={shape:n,value:e,dtype:t};return F.runKernel(lh,{},s)}function P$(n,e,t){const s=E(n,"x","clipByValue");if(k(e<=t,()=>`Error in clip: min (${e}) must be less than or equal to max (${t}).`),e===t)return nc(s.shape,e,s.dtype);const o={x:s},r={clipValueMin:e,clipValueMax:t};return F.runKernel(zr,o,r)}const Zt=L({clipByValue_:P$});function B$(n){return Mt(n,0)}const z$=L({concat1d_:B$});function V$(n,e){return Mt(n,e)}const W$=L({concat2d_:V$});function U$(n,e){return Mt(n,e)}const G$=L({concat3d_:U$});function H$(n,e){return Mt(n,e)}const j$=L({concat4d_:H$});function q$(n,e,t,s,o="NHWC",r=[1,1],i){const a=E(n,"x","conv2d","float32"),l=E(e,"filter","conv2d","float32");let c=a,u=!1;a.rank===3&&(u=!0,c=_(a,[1,a.shape[0],a.shape[1],a.shape[2]])),k(c.rank===4,()=>`Error in conv2d: input must be rank 4, but got rank ${c.rank}.`),k(l.rank===4,()=>`Error in conv2d: filter must be rank 4, but got rank ${l.rank}.`),zt("conv2d",s,i);const h=o==="NHWC"?c.shape[3]:c.shape[1];k(h===l.shape[2],()=>`Error in conv2d: depth of input (${h}) must match input depth for filter ${l.shape[2]}.`),k(kt(t,r),()=>`Error in conv2D: Either strides or dilations must be 1. Got strides ${t} and dilations '${r}'`),k(Js(r),()=>"Error in conv2D: Dilated rates should be larger than 0."),k(Js(t),()=>"Error in conv2D: Strides should be larger than 0.");const d={x:c,filter:l},p={strides:t,pad:s,dataFormat:o,dilations:r,dimRoundingMode:i},f=F.runKernel(al,d,p);return u?_(f,[f.shape[1],f.shape[2],f.shape[3]]):f}const Qs=L({conv2d_:q$});function K$(n,e,t,s,o="NWC",r=1,i){const a=E(n,"x","conv1d"),l=E(e,"filter","conv1d");let c=a,u=!1;a.rank===2&&(u=!0,c=_(a,[1,a.shape[0],a.shape[1]])),k(c.rank===3,()=>`Error in conv1d: input must be rank 3, but got rank ${c.rank}.`),k(l.rank===3,()=>`Error in conv1d: filter must be rank 3, but got rank ${l.rank}.`),zt("conv1d",s,i),k(c.shape[2]===l.shape[1],()=>`Error in conv1d: depth of input (${c.shape[2]}) must match input depth for filter ${l.shape[1]}.`),k(kt(t,r),()=>`Error in conv1D: Either stride or dilation must be 1. Got stride ${t} and dilation '${r}'`),k(Js(r),()=>"Error in conv1D: Dilated rates should be larger than 0."),k(Js(t),()=>"Error in conv1D: Stride should be larger than 0."),k(o==="NWC",()=>`Error in conv1d: got dataFormat of ${o} but only NWC is currently supported.`);const h=_(l,[1,l.shape[0],l.shape[1],l.shape[2]]),d=_(c,[c.shape[0],1,c.shape[1],c.shape[2]]),g=Qs(d,h,[1,t],s,"NHWC",[1,r],i);return u?_(g,[g.shape[2],g.shape[3]]):_(g,[g.shape[0],g.shape[2],g.shape[3]])}const Rg=L({conv1d_:K$});function X$(n,e,t,s,o,r="NHWC",i){k(n.length===e.rank,()=>`Length of inShape (${n.length}) and rank of dy (${e.rank}) must match`);let a=n,l=e,c=!1;e.rank===3&&(c=!0,l=_(e,[1,e.shape[0],e.shape[1],e.shape[2]]),a=[1,n[0],n[1],n[2]]),k(a.length===4,()=>`Error in conv2dDerInput: inShape must be length 4, but got length ${a.length}.`),k(l.rank===4,()=>`Error in conv2dDerInput: dy must be rank 4, but got rank ${l.rank}`),k(t.rank===4,()=>`Error in conv2dDerInput: filter must be rank 4, but got rank ${t.rank}`);const u=r==="NHWC"?a[3]:a[1],h=r==="NHWC"?l.shape[3]:l.shape[1];k(u===t.shape[2],()=>`Error in conv2dDerInput: depth of input (${u}) must match input depth for filter ${t.shape[2]}.`),k(h===t.shape[3],()=>`Error in conv2dDerInput: depth of output (${h}) must match output depth for filter ${t.shape[3]}.`),zt("conv2dDerInput",o,i);const d={dy:l,filter:t},p={strides:s,pad:o,dataFormat:r,dimRoundingMode:i,inputShape:a},f=F.runKernel(ll,d,p);return c?_(f,[f.shape[1],f.shape[2],f.shape[3]]):f}const Oh=L({conv2DBackpropInput_:X$});function Y$(n,e,t,s,o,r){const i=E(n,"x","conv2dTranspose"),a=E(e,"filter","conv2dTranspose");return Oh(t,i,a,s,o,"NHWC",r)}const Dg=L({conv2dTranspose_:Y$});function Z$(n,e,t,s,o="NDHWC",r=[1,1,1]){const i=E(n,"x","conv3d"),a=E(e,"filter","conv3d");let l=i,c=!1;i.rank===4&&(c=!0,l=_(i,[1,i.shape[0],i.shape[1],i.shape[2],i.shape[3]])),k(l.rank===5,()=>`Error in conv3d: input must be rank 5, but got rank ${l.rank}.`),k(a.rank===5,()=>`Error in conv3d: filter must be rank 5, but got rank ${a.rank}.`),k(l.shape[4]===a.shape[3],()=>`Error in conv3d: depth of input (${l.shape[4]}) must match input depth for filter ${a.shape[3]}.`),k(kt(t,r),()=>`Error in conv3D: Either strides or dilations must be 1. Got strides ${t} and dilations '${r}'`),k(o==="NDHWC",()=>`Error in conv3d: got dataFormat of ${o} but only NDHWC is currently supported.`),k(Js(r),()=>"Error in conv3D: Dilated rates should be larger than 0."),k(Js(t),()=>"Error in conv3D: Strides should be larger than 0.");const u={x:l,filter:a},h={strides:t,pad:s,dataFormat:o,dilations:r},d=F.runKernel(cl,u,h);return c?_(d,[d.shape[1],d.shape[2],d.shape[3],d.shape[4]]):d}const J$=L({conv3d_:Z$});function Q$(n,e,t,s,o){k(n.length===e.rank,()=>`Length of inShape (${n.length}) and rank of dy (${e.rank}) must match`);let r=n,i=e,a=!1;e.rank===4&&(a=!0,i=_(e,[1,e.shape[0],e.shape[1],e.shape[2],e.shape[3]]),r=[1,n[0],n[1],n[2],n[3]]);const l=r[4],c=i.shape[4];k(r.length===5,()=>`Error in conv3dDerInput: inShape must be length 5, but got length ${r.length}.`),k(i.rank===5,()=>`Error in conv3dDerInput: dy must be rank 5, but got rank ${i.rank}`),k(t.rank===5,()=>`Error in conv3dDerInput: filter must be rank 5, but got rank ${t.rank}`),k(l===t.shape[3],()=>`Error in conv3dDerInput: depth of input (${l}) must match input depth for filter ${t.shape[3]}.`),k(c===t.shape[4],()=>`Error in conv3dDerInput: depth of output (${c}) must match output depth for filter ${t.shape[4]}.`);const u={dy:i,filter:t},h={pad:o,strides:s,inputShape:r},d=F.runKernel(Ju,u,h);return a?_(d,[d.shape[1],d.shape[2],d.shape[3],d.shape[4]]):d}const Ag=L({conv3DBackpropInput_:Q$});function ev(n,e,t,s,o){const r=E(n,"x","conv3dTranspose"),i=E(e,"filter","conv3dTranspose");return Ag(t,r,i,s,o)}const tv=L({conv3dTranspose_:ev});function nv(n){const t={x:E(n,"x","cos","float32")};return F.runKernel(Vr,t)}const _h=L({cos_:nv});function sv(n){const t={x:E(n,"x","cosh","float32")};return F.runKernel(Wr,t)}const Fg=L({cosh_:sv});function ov(n,e=0,t=!1,s=!1){const r={x:E(n,"x","cumprod")},i={axis:e,exclusive:t,reverse:s};return F.runKernel(Qu,r,i)}const hu=L({cumprod_:ov});function rv(n,e=0,t=!1,s=!1){const r={x:E(n,"x","cumsum")},i={axis:e,exclusive:t,reverse:s};return F.runKernel(ul,r,i)}const Og=L({cumsum_:rv});function iv(n,e,t,s=!1){const o=E(n,"x","denseBincount"),r=E(e,"weights","denseBincount");k(o.dtype==="int32",()=>`Error in denseBincount: input dtype must be int32, but got ${o.dtype}`),k(o.rank<=2,()=>`Error in denseBincount: input must be at most rank 2, but got rank ${o.rank}.`),k(t>=0,()=>`size must be non-negative, but got ${t}.`),k(r.size===o.size||r.size===0,()=>`Error in denseBincount: weights must have the same shape as x or 0-length, but got x shape: ${o.shape}, weights shape: ${r.shape}.`);const i={x:o,weights:r},a={size:t,binaryOutput:s};return F.runKernel(th,i,a)}const Up=L({denseBincount_:iv});function av(n,e,t="NHWC"){const s=E(n,"x","depthToSpace","float32"),o=t==="NHWC"?s.shape[1]:s.shape[2],r=t==="NHWC"?s.shape[2]:s.shape[3],i=t==="NHWC"?s.shape[3]:s.shape[1];k(e>1,()=>`blockSize should be > 1 for depthToSpace, but was: ${e}`),k(o*e>=0,()=>`Negative dimension size caused by overflow when multiplying
    ${o} and ${e}  for depthToSpace with input shape
    ${s.shape}`),k(r*e>=0,()=>`Negative dimension size caused by overflow when multiplying
    ${r} and ${e} for depthToSpace with input shape
        ${s.shape}`),k(i%(e*e)===0,()=>`Dimension size must be evenly divisible by ${e*e} but is ${i} for depthToSpace with input shape ${s.shape}`);const a={x:s},l={blockSize:e,dataFormat:t};return F.runKernel(nh,a,l)}const lv=L({depthToSpace_:av});function cv(n,e,t,s,o="NHWC",r=[1,1],i){const a=E(n,"x","depthwiseConv2d","float32"),l=E(e,"filter","depthwiseConv2d","float32");let c=a,u=!1;a.rank===3&&(u=!0,c=_(a,[1,a.shape[0],a.shape[1],a.shape[2]])),k(c.rank===4,()=>`Error in depthwiseConv2d: input must be rank 4, but got rank ${c.rank}.`),k(l.rank===4,()=>`Error in depthwiseConv2d: filter must be rank 4, but got rank ${l.rank}.`);const h=o==="NHWC"?c.shape[3]:c.shape[1];k(h===l.shape[2],()=>`Error in depthwiseConv2d: number of input channels (${h}) must match the inChannels dimension in filter ${l.shape[2]}.`),zt("depthwiseConv2d",s,i);const d={x:c,filter:l},p={strides:t,pad:s,dataFormat:o,dilations:r,dimRoundingMode:i},f=F.runKernel(hl,d,p);return u?_(f,[f.shape[1],f.shape[2],f.shape[3]]):f}const Lh=L({depthwiseConv2d_:cv});function uv(n,e,t,s,o=[1,1],r="NHWC"){const i=E(n,"x","dilation2d"),a=E(e,"filter","dilation2d");k(i.rank===3||i.rank===4,()=>`Error in dilation2d: input must be rank 3 or 4, but got rank ${i.rank}.`),k(a.rank===3,()=>`Error in dilation2d: filter must be rank 3, but got rank ${a.rank}.`),k(r==="NHWC",()=>`Error in dilation2d: Only NHWC is currently supported, but got dataFormat of ${r}`);let l=i,c=!1;i.rank===3&&(l=_(i,[1,i.shape[0],i.shape[1],i.shape[2]]),c=!0),k(l.shape[3]===a.shape[2],()=>`Error in dilation2d:  input and filter must have the same depth: ${l.shape[3]} vs ${a.shape[2]}`);const u={x:l,filter:a},h={strides:t,pad:s,dilations:o},d=F.runKernel(dl,u,h);return c?_(d,[d.shape[1],d.shape[2],d.shape[3]]):d}const hv=L({dilation2d_:uv});function Ao(n,e){const t=n.length,s=[];for(let o=0;o<t;o++){const r=t-1-o,i=n[r]||1;(e[e.length-1-o]||1)>1&&i===1&&s.unshift(r)}return s}function ut(n,e){const t=[];for(let s=0;s<e.length;s++){const o=n[n.length-s-1],r=e.length-s-1,i=e[r];(o==null||o===1&&i>1)&&t.unshift(r)}return t}function ge(n,e){const t=Math.max(n.length,e.length),s=new Array(t);for(let o=0;o<t;o++){let r=n[n.length-o-1];r==null&&(r=1);let i=e[e.length-o-1];if(i==null&&(i=1),r===1)s[t-o-1]=i;else if(i===1)s[t-o-1]=r;else if(r!==i){const a=`Operands could not be broadcast together with shapes ${n} and ${e}.`;throw Error(a)}else s[t-o-1]=r}return s}function dv(n,e){let t=E(n,"a","equal","string_or_numeric"),s=E(e,"b","equal","string_or_numeric");[t,s]=Je(t,s),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(pl,o)}const Mn=L({equal_:dv});function pv(n,e,t){const s=E(e,"a","where"),o=E(t,"b","where"),r=E(n,"condition","where","bool"),i=ge(ge(r.shape,s.shape),o.shape),a=pr(r,i),l=pr(s,i),c=pr(o,i),u={condition:a,t:l,e:c};return F.runKernel(Ul,u)}const Dt=L({where_:pv});function fv(n){const t={x:E(n,"x","zerosLike")};return F.runKernel(Zl,t)}const ke=L({zerosLike_:fv});function mv(n,e){let t=E(n,"a","div"),s=E(e,"b","div");[t,s]=Je(t,s);const o=he(t,s),r=ke(o),i=Mn(s,r);return Dt(i,r,o)}const gv=L({divNoNan_:mv});function xv(n,e){const t=E(n,"t1","dot"),s=E(e,"t2","dot");k((t.rank===1||t.rank===2)&&(s.rank===1||s.rank===2),()=>`Error in dot: inputs must all be rank 1 or 2, but got ranks ${t.rank} and ${s.rank}.`);const o=t.rank===1?t.size:t.shape[1],r=s.rank===1?s.size:s.shape[0];if(k(o===r,()=>`Error in dot: inner dimensions of inputs must match, but got ${o} and ${r}.`),t.rank===1&&s.rank===1){const i=_(t,[1,-1]),a=_(s,[-1,1]),l=Te(i,a);return _(l,[])}else if(t.rank===1&&s.rank===2){const i=_(t,[1,-1]),a=_(s,[s.shape[0],s.shape[1]]),l=Te(i,a);return _(l,[l.size])}else if(t.rank===2&&s.rank===1){const i=_(s,[-1,1]),a=Te(t,i);return _(a,[a.size])}else{const i=_(s,[s.shape[0],s.shape[1]]);return Te(t,i)}}const bv=L({dot_:xv});function yv(n,...e){const t=e.map((o,r)=>E(o,`tensors${r}`,"einsum")),s={equation:n};return F.runKernel(rh,t,s)}const or=L({einsum_:yv});function wv(n){const t={x:E(n,"x","elu","float32")};return F.runKernel(Gr,t)}const sc=L({elu_:wv});function Cv(n){let e=E(n,"x","erf");k(e.dtype==="int32"||e.dtype==="float32",()=>"Input dtype must be `int32` or `float32`."),e.dtype==="int32"&&(e=oe(e,"float32"));const t={x:e};return F.runKernel(Hr,t)}const _g=L({erf_:Cv});function Mh(n,e){for(let t=0;t<n.length;++t)if(n[n.length-t-1]!==e-1-t)return!1;return!0}function Lg(n,e,t){const s=n.length+e.length,o=[];let r=0,i=0;for(let a=0;a<s;a++)t.indexOf(a)===-1?o.push(n[r++]):o.push(e[i++]);return o}function mt(n,e){const t=[],s=n.length;for(let r=0;r<s;r++)e.indexOf(r)===-1&&t.push(n[r]);const o=e.map(r=>n[r]);return[t,o]}function ot(n,e){const t=e.map(s=>1);return Lg(n,t,e)}function wt(n,e,t){k(Mh(e,t),()=>`${n} supports only inner-most axes for now. Got axes ${e} and rank-${t} input.`)}function Ke(n,e){if(Mh(n,e))return null;const t=[];for(let s=0;s<e;++s)n.indexOf(s)===-1&&t.push(s);return n.forEach(s=>t.push(s)),t}function Ss(n){return n.map((e,t)=>[t,e]).sort((e,t)=>e[1]-t[1]).map(e=>e[0])}function Qe(n,e){const t=[];for(let s=e-n;s<e;++s)t.push(s);return t}function $v(n,e=null,t=!1){const o={x:E(n,"x","max")},r={reductionIndices:e,keepDims:t};return F.runKernel(kl,o,r)}const yn=L({max_:$v});function vv(n,e=null,t=!1){const o={x:E(n,"x","min")},r={axis:e,keepDims:t};return F.runKernel(El,o,r)}const Ta=L({min_:vv});function Iv(n,e){let t=E(n,"base","pow"),s=E(e,"exp","pow");[t,s]=Je(t,s);const o={a:t,b:s};return F.runKernel(ai,o)}const eo=L({pow_:Iv});function Ee(n,e){if((an(n)&&e!=="string"||Array.isArray(n))&&e!=="complex64")throw new Error("Error creating a new Scalar: value must be a primitive (number|boolean|string)");if(e==="string"&&an(n)&&!(n instanceof Uint8Array))throw new Error("When making a scalar from encoded string, the value must be `Uint8Array`.");return Ni(n,[],[],e)}function kv(n){const t={x:E(n,"x","sqrt","float32")};return F.runKernel(yi,t)}const It=L({sqrt_:kv});function Sv(n){const e=E(n,"x","square"),t={};return F.runKernel("Square",{x:e},t)}const We=L({square_:Sv});function Nv(n,e=null,t=!1){let s=E(n,"x","sum");s.dtype==="bool"&&(s=oe(s,"int32"));const o={x:s},r={axis:e,keepDims:t};return F.runKernel(Hl,o,r)}const ue=L({sum_:Nv});function Tv(n,e="euclidean",t=null,s=!1){n=E(n,"x","norm");const o=Mg(n,e,t);let r=o.shape;if(s){const i=Ce(t,n.shape);r=ot(o.shape,i)}return _(o,r)}function Mg(n,e,t=null){if(n.rank===0)return Tt(n);if(n.rank!==1&&t===null)return Mg(_(n,[-1]),e,t);if(n.rank===1||typeof t=="number"||Array.isArray(t)&&t.length===1){if(e===1)return ue(Tt(n),t);if(e===1/0)return yn(Tt(n),t);if(e===-1/0)return Ta(Tt(n),t);if(e==="euclidean"||e===2)return It(ue(eo(Tt(n),Ee(2,"int32")),t));throw new Error(`Error in norm: invalid ord value: ${e}`)}if(Array.isArray(t)&&t.length===2){if(e===1)return yn(ue(Tt(n),t[0]),t[1]-1);if(e===1/0)return yn(ue(Tt(n),t[1]),t[0]);if(e===-1/0)return Ta(ue(Tt(n),t[1]),t[0]);if(e==="fro"||e==="euclidean")return It(ue(We(n),t));throw new Error(`Error in norm: invalid ord value: ${e}`)}throw new Error(`Error in norm: invalid axis: ${t}`)}const oc=L({norm_:Tv});function Ev(n,e=null,t=!1){return oc(n,"euclidean",e,t)}const Rv=L({euclideanNorm_:Ev});function Dv(n){const t={x:E(n,"x","exp")};return F.runKernel(jr,t)}const Pn=L({exp_:Dv});function Av(n,e=0){const t=E(n,"x","expandDims","string_or_numeric");k(e<=t.rank,()=>"Axis must be <= rank of the tensor");const s={input:t},o={dim:e};return F.runKernel(fl,s,o)}const _t=L({expandDims_:Av});function Fv(n){const t={x:E(n,"x","expm1")};return F.runKernel(qr,t)}const Ov=L({expm1_:Fv});function _v(n,e){const t=E(n,"x","tile","string_or_numeric");k(t.rank===e.length,()=>`Error in transpose: rank of input ${t.rank} must match length of reps ${e}.`);const s={x:t},o={reps:e};return F.runKernel(Ii,s,o)}const xn=L({tile_:_v});function Lv(n,e,t,s="float32"){e==null&&(e=n);const o=we([n,e],s),r=n<=e?n:e;for(let a=0;a<r;++a)o.set(1,a,a);const i=_(o.toTensor(),[n,e]);if(t==null)return i;if(t.length===1)return xn(_t(i,0),[t[0],1,1]);if(t.length===2)return xn(_t(_t(i,0),0),[t[0],t[1],1,1]);if(t.length===3)return xn(_t(_t(_t(i,0),0),0),[t[0],t[1],t[2],1,1]);throw new Error(`eye() currently supports only 1D and 2D batchShapes, but received ${t.length}D.`)}const Pg=L({eye_:Lv});function Mv(n){const t={x:E(n,"x","floor","float32")};return F.runKernel(Kr,t)}const rc=L({floor_:Mv});function Pv(n,e,t=0,s=0){const o=E(n,"x","gather"),r=E(e,"indices","gather","int32"),i={x:o,indices:r},a={axis:t,batchDims:s};return F.runKernel(gl,i,a)}const Ph=L({gather_:Pv});function Bv(n,e){let t=E(n,"a","greater","string_or_numeric"),s=E(e,"b","greater","string_or_numeric");[t,s]=Je(t,s),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(xl,o)}const Jt=L({greater_:Bv});function zv(n,e){let t=E(n,"a","greaterEqual","string_or_numeric"),s=E(e,"b","greaterEqual","string_or_numeric");[t,s]=Je(t,s),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(Yr,o)}const co=L({greaterEqual_:zv});function Vv(n){const t={input:E(n,"input","imag")};return F.runKernel(hh,t)}const Bh=L({imag_:Vv});function Wv(n){const t={x:E(n,"x","isFinite")};return F.runKernel(Jr,t)}const Uv=L({isFinite_:Wv});function Gv(n){const t={x:E(n,"x","isInf")};return F.runKernel(Qr,t)}const Hv=L({isInf_:Gv});function jv(n){const t={x:E(n,"x","isNaN")};return F.runKernel(ei,t)}const qv=L({isNaN_:jv});function Kv(n,e=.2){const s={x:E(n,"x","leakyRelu")},o={alpha:e};return F.runKernel(bl,s,o)}const zh=L({leakyRelu_:Kv});function Xv(n,e){let t=E(n,"a","less","string_or_numeric"),s=E(e,"b","less","string_or_numeric");[t,s]=Je(t,s),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(yl,o)}const Ea=L({less_:Xv});function Yv(n,e){let t=E(n,"a","lessEqual","string_or_numeric"),s=E(e,"b","lessEqual","string_or_numeric");[t,s]=Je(t,s),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(wl,o)}const Go=L({lessEqual_:Yv});function Zv(n,e=5,t=1,s=1,o=.5){const r=E(n,"x","localResponseNormalization");k(r.rank===4||r.rank===3,()=>`Error in localResponseNormalization: x must be rank 3 or 4 but got
               rank ${r.rank}.`),k(Eo(e),()=>`Error in localResponseNormalization: depthRadius must be an integer but got depthRadius ${e}.`);let i=r,a=!1;r.rank===3&&(a=!0,i=_(r,[1,r.shape[0],r.shape[1],r.shape[2]]));const l={x:i},c={depthRadius:e,bias:t,alpha:s,beta:o},u=F.runKernel(Il,l,c);return a?_(u,[u.shape[1],u.shape[2],u.shape[3]]):u}const Jv=L({localResponseNormalization_:Zv});function Qv(n){const t={x:E(n,"x","log","float32")};return F.runKernel(ti,t)}const Bn=L({log_:Qv});function eI(n){const t={x:E(n,"x","log1p")};return F.runKernel(ni,t)}const Bg=L({log1p_:eI});function tI(n,e){k(Yc(n),()=>"The f passed in variableGrads(f) must be a function"),k(e==null||Array.isArray(e)&&e.every(c=>c instanceof Na),()=>"The varList passed in variableGrads(f, varList) must be an array of variables");const t=e!=null;if(!t){e=[];for(const c in F.registeredVariables)e.push(F.registeredVariables[c])}const s=t?e.filter(c=>!c.trainable):null,o=e.length;e=e.filter(c=>c.trainable),k(e.length>0,()=>`variableGrads() expects at least one of the input variables to be trainable, but none of the ${o} variables is trainable.`);const r=!0,{value:i,grads:a}=F.gradients(n,e,null,r);k(a.some(c=>c!=null),()=>"Cannot find a connection between any variable and the result of the loss function y=f(x). Please make sure the operations that use variables are inside the function f passed to minimize()."),k(i.rank===0,()=>`The f passed in variableGrads(f) must return a scalar, but it returned a rank-${i.rank} tensor`);const l={};return e.forEach((c,u)=>{a[u]!=null&&(l[c.name]=a[u])}),s?.forEach(c=>l[c.name]=null),{value:i,grads:l}}function Fo(n){return F.customGrad(n)}function nI(n){const t={x:E(n,"x","neg")};return F.runKernel(Dl,t)}const Ze=L({neg_:nI});function sI(n){const t={x:E(n,"x","softplus")};return F.runKernel(bi,t)}const Ei=L({softplus_:sI});function oI(n){const e=E(n,"x","logSigmoid");return Fo(s=>({value:Ze(Ei(Ze(s))),gradFunc:i=>A(i,Uo(Ze(s)))}))(e)}const rI=L({logSigmoid_:oI});function iI(n,e){let t=E(n,"a","sub"),s=E(e,"b","sub");[t,s]=Je(t,s);const o={a:t,b:s};return F.runKernel(Ci,o)}const fe=L({sub_:iI});function aI(n,e=-1){const t=E(n,"logits","logSoftmax");if(e===-1&&(e=t.rank-1),e!==t.rank-1)throw Error(`Log Softmax along a non-last dimension is not yet supported. Logits was rank ${t.rank} and axis was ${e}`);return Fo((o,r)=>{const a=yn(o,e,!0),l=fe(o,a),c=fe(oe(l,"float32"),Bn(ue(Pn(l),e,!0)));return r([c]),{value:c,gradFunc:(h,d)=>{const[p]=d,f=!0,m=Pn(p);return fe(h,A(ue(h,e,f),m))}}})(t)}const zg=L({logSoftmax_:aI});function lI(n,e=null,t=!1){const s=E(n,"x","logSumExp"),o=Ce(e,s.shape),r=yn(s,o,!0),i=fe(s,r),a=Pn(i),l=ue(a,o),c=Bn(l),u=Q(_(r,c.shape),c);if(t){const h=ot(u.shape,o);return _(u,h)}return u}const Vg=L({logSumExp_:lI});function cI(n,e){const t=E(n,"a","logicalAnd","bool"),s=E(e,"b","logicalAnd","bool");ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(Cl,o)}const Xn=L({logicalAnd_:cI});function uI(n){const t={x:E(n,"x","logicalNot","bool")};return F.runKernel($l,t)}const Vh=L({logicalNot_:uI});function hI(n,e){const t=E(n,"a","logicalOr","bool"),s=E(e,"b","logicalOr","bool");ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(vl,o)}const Wg=L({logicalOr_:hI});function dI(n,e){const t=E(n,"a","logicalXor","bool"),s=E(e,"b","logicalXor","bool");return ge(t.shape,s.shape),Xn(Wg(n,e),Vh(Xn(n,e)))}const pI=L({logicalXor_:dI});function fI(n,e,t,s,o){const r=E(n,"x","maxPool"),i=1;let a=r,l=!1;r.rank===3&&(l=!0,a=_(r,[1,r.shape[0],r.shape[1],r.shape[2]])),k(a.rank===4,()=>`Error in maxPool: input must be rank 4 but got rank ${a.rank}.`),k(kt(t,i),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${t} and dilations '${i}'`),zt("maxPool",s,o);const c={x:a},u={filterSize:e,strides:t,pad:s,dimRoundingMode:o},h=F.runKernel(Sl,c,u);return l?_(h,[h.shape[1],h.shape[2],h.shape[3]]):h}const Wh=L({maxPool_:fI});function mI(n,e=[1,1,1],t,s,o,r="NDHWC"){const i=E(n,"x","maxPool3d");let a=i,l=!1;i.rank===4&&(l=!0,a=_(i,[1,i.shape[0],i.shape[1],i.shape[2],i.shape[3]])),k(a.rank===5,()=>`Error in maxPool3d: x must be rank 5 but got rank ${a.rank}.`),k(r==="NDHWC",()=>`Error in maxPool3d: Only NDHWC is currently supported, but got dataFormat of ${r}`),zt("maxPool3d",s,o);const c={x:a},u={filterSize:e,strides:t,pad:s,dimRoundingMode:o,dataFormat:r},h=F.runKernel(Nl,c,u);return l?_(h,[h.shape[1],h.shape[2],h.shape[3],h.shape[4]]):h}const gI=L({maxPool3d_:mI});function xI(n,e){let t=E(n,"a","maximum"),s=E(e,"b","maximum");[t,s]=Je(t,s),t.dtype==="bool"&&(t=oe(t,"int32"),s=oe(s,"int32")),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(si,o)}const Ns=L({maximum_:xI});function bI(n,e=null,t=!1){const o={x:E(n,"x","mean")},r={axis:e,keepDims:t};return F.runKernel(Tl,o,r)}const nt=L({mean_:bI});function st(n,e="float32"){if(Qn(n),e==="complex64"){const s=st(n,"float32"),o=st(n,"float32");return Do(s,o)}const t=vt(q(n),e);return F.makeTensor(t,n,e)}function Ts(n,e="float32"){if(Qn(n),e==="complex64"){const s=Ts(n,"float32"),o=st(n,"float32");return Do(s,o)}const t=Bu(q(n),e);return F.makeTensor(t,n,e)}function yI(n,e){let t=E(n,"a","minimum"),s=E(e,"b","minimum");[t,s]=Je(t,s),t.dtype==="bool"&&(t=oe(t,"int32"),s=oe(s,"int32")),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(oi,o)}const wr=L({minimum_:yI});function wI(n,e,t){k(t==="reflect"||t==="symmetric",()=>`Invalid mode. Mode must be either reflect or symmetric. Got ${t}.`);const s=E(n,"x","mirrorPad");if(s.rank===0)throw new Error("mirrorPad(scalar) is not defined. Pass non-scalar to mirrorPad");k(e.length===s.rank,()=>`Padding doesn't match input. Must be ${s.rank}. Got ${e.length}.`);const o=t==="reflect"?1:0;for(let a=0;a<s.rank;a++)k(e[a].length===2,()=>"Invalid number of paddings. Must be length of 2 each."),k(e[a][0]>=0&&e[a][0]<=s.shape[a]-o&&e[a][1]>=0&&e[a][1]<=s.shape[a]-o,()=>`Padding in dimension ${a} cannot be greater than or equal to ${s.shape[a]-o} or less than 0 for input of shape ${s.shape}`);const r={paddings:e,mode:t},i={x:s};return F.runKernel(Rl,i,r)}const CI=L({mirrorPad_:wI});function $I(n,e){let t=E(n,"a","mod"),s=E(e,"b","mod");[t,s]=Je(t,s);const o={a:t,b:s};return F.runKernel(ri,o)}const vI=L({mod_:$I});function II(n,e=null,t=!1){n=E(n,"x","moments");const s=Ce(e,n.shape),o=nt(n,s,t);let r=o.shape;t||(r=ot(o.shape,s));const i=We(fe(oe(n,"float32"),_(o,r))),a=nt(i,s,t);return{mean:o,variance:a}}const Uh=L({moments_:II});function kI(n,e){let t=E(n,"a","notEqual","string_or_numeric"),s=E(e,"b","notEqual","string_or_numeric");[t,s]=Je(t,s),ge(t.shape,s.shape);const o={a:t,b:s};return F.runKernel(Al,o)}const Ra=L({notEqual_:kI});function SI(n,e,t=1,s=0,o="int32"){if(e<2)throw new Error(`Error in oneHot: depth must be >=2, but it is ${e}`);const i={indices:E(n,"indices","oneHot","int32")},a={dtype:o,depth:e,onValue:t,offValue:s};return F.runKernel(Ol,i,a)}const Ug=L({oneHot_:SI});function NI(n){const t={x:E(n,"x","onesLike")};return F.runKernel(Fl,t)}const ln=L({onesLike_:NI});function TI(n,e,t=0){const s=E(n,"x","pad");if(s.rank===0)throw new Error("pad(scalar) is not defined. Pass non-scalar to pad");const o={paddings:e,constantValue:t},r={x:s};return F.runKernel(Ll,r,o)}const Gh=L({pad_:TI});function EI(n,e,t){const s=E(n,"x","spaceToBatchND");k(s.rank>=1+e.length,()=>`input rank ${s.rank} should be > than [blockShape] ${e.length}`),k(t.length===e.length,()=>`paddings.shape[0] ${t.length} must be equal to [blockShape] ${e.length}`),k(s.shape.reduce((i,a,l)=>l>0&&l<=e.length?i&&(a+t[l-1][0]+t[l-1][1])%e[l-1]===0:i,!0),()=>`input spatial dimensions ${s.shape.slice(1)} with paddings ${t.toString()} must be divisible by blockShapes ${e.toString()}`);const o={x:s},r={blockShape:e,paddings:t};return F.runKernel(jl,o,r)}const Hh=L({spaceToBatchND_:EI});function RI(n,e,t,s,o,r,i){o==null&&(o=[1,1]),r==null&&(r=1),s===0&&(s="valid");const a=E(n,"x","maxPool");let l=a,c=!1;a.rank===3&&(c=!0,l=_(a,[1,a.shape[0],a.shape[1],a.shape[2]])),k(kt(r,o),()=>`Error in pool: Either strides or dilations must be 1. Got strides ${r} and dilations '${o}'`);const u=cn(l.shape,e,r,o,s),h=[u.dilationHeight,u.dilationWidth];let d;s==="same"?d=AI([u.filterHeight,u.filterWidth],h):d=[[0,0],[0,0]];const p=h[0]===1&&h[1]===1,[f,m]=DI([u.inHeight,u.inWidth],h,d),g=p?s:"valid",x=p?l:Hh(l,h,f),w=(t==="avg"?()=>Ah(x,e,r,g,i):()=>Wh(x,e,r,g,i))(),y=p?w:Fh(w,h,m);return c?_(y,[y.shape[1],y.shape[2],y.shape[3]]):y}function DI(n,e,t){const s=t.map(u=>u[0]),o=t.map(u=>u[1]),r=n.concat(s,o),i=e.map((u,h)=>(u-r[h]%u)%u),a=o.map((u,h)=>u+i[h]),l=e.map((u,h)=>[s[h],a[h]]),c=e.map((u,h)=>[0,i[h]]);return[l,c]}function AI(n,e){const s=n.map((i,a)=>i+(i-1)*(e[a]-1)).map(i=>i-1),o=s.map(i=>Math.floor(i/2)),r=s.map((i,a)=>i-o[a]);return s.map((i,a)=>[o[a],r[a]])}const FI=L({pool_:RI});function OI(n,e){const t=E(n,"x","prelu"),s=E(e,"alpha","prelu"),o={x:t,alpha:s};return F.runKernel(Ml,o)}const jh=L({prelu_:OI});function _I(n,e=null,t=!1){let s=E(n,"x","prod");s.dtype==="bool"&&(s=oe(s,"int32"));const o={x:s},r={axis:e,keepDims:t};return F.runKernel(Pl,o,r)}const LI=L({prod_:_I});var da={exports:{}},MI=da.exports,Gp;function PI(){return Gp||(Gp=1,(function(n){(function(e,t,s){function o(l){var c=this,u=a();c.next=function(){var h=2091639*c.s0+c.c*23283064365386963e-26;return c.s0=c.s1,c.s1=c.s2,c.s2=h-(c.c=h|0)},c.c=1,c.s0=u(" "),c.s1=u(" "),c.s2=u(" "),c.s0-=u(l),c.s0<0&&(c.s0+=1),c.s1-=u(l),c.s1<0&&(c.s1+=1),c.s2-=u(l),c.s2<0&&(c.s2+=1),u=null}function r(l,c){return c.c=l.c,c.s0=l.s0,c.s1=l.s1,c.s2=l.s2,c}function i(l,c){var u=new o(l),h=c&&c.state,d=u.next;return d.int32=function(){return u.next()*4294967296|0},d.double=function(){return d()+(d()*2097152|0)*11102230246251565e-32},d.quick=d,h&&(typeof h=="object"&&r(h,u),d.state=function(){return r(u,{})}),d}function a(){var l=4022871197,c=function(u){u=String(u);for(var h=0;h<u.length;h++){l+=u.charCodeAt(h);var d=.02519603282416938*l;l=d>>>0,d-=l,d*=l,l=d>>>0,d-=l,l+=d*4294967296}return(l>>>0)*23283064365386963e-26};return c}t&&t.exports?t.exports=i:this.alea=i})(MI,n)})(da)),da.exports}var pa={exports:{}},BI=pa.exports,Hp;function zI(){return Hp||(Hp=1,(function(n){(function(e,t,s){function o(a){var l=this,c="";l.x=0,l.y=0,l.z=0,l.w=0,l.next=function(){var h=l.x^l.x<<11;return l.x=l.y,l.y=l.z,l.z=l.w,l.w^=l.w>>>19^h^h>>>8},a===(a|0)?l.x=a:c+=a;for(var u=0;u<c.length+64;u++)l.x^=c.charCodeAt(u)|0,l.next()}function r(a,l){return l.x=a.x,l.y=a.y,l.z=a.z,l.w=a.w,l}function i(a,l){var c=new o(a),u=l&&l.state,h=function(){return(c.next()>>>0)/4294967296};return h.double=function(){do var d=c.next()>>>11,p=(c.next()>>>0)/4294967296,f=(d+p)/(1<<21);while(f===0);return f},h.int32=c.next,h.quick=h,u&&(typeof u=="object"&&r(u,c),h.state=function(){return r(c,{})}),h}t&&t.exports?t.exports=i:this.xor128=i})(BI,n)})(pa)),pa.exports}var fa={exports:{}},VI=fa.exports,jp;function WI(){return jp||(jp=1,(function(n){(function(e,t,s){function o(a){var l=this,c="";l.next=function(){var h=l.x^l.x>>>2;return l.x=l.y,l.y=l.z,l.z=l.w,l.w=l.v,(l.d=l.d+362437|0)+(l.v=l.v^l.v<<4^(h^h<<1))|0},l.x=0,l.y=0,l.z=0,l.w=0,l.v=0,a===(a|0)?l.x=a:c+=a;for(var u=0;u<c.length+64;u++)l.x^=c.charCodeAt(u)|0,u==c.length&&(l.d=l.x<<10^l.x>>>4),l.next()}function r(a,l){return l.x=a.x,l.y=a.y,l.z=a.z,l.w=a.w,l.v=a.v,l.d=a.d,l}function i(a,l){var c=new o(a),u=l&&l.state,h=function(){return(c.next()>>>0)/4294967296};return h.double=function(){do var d=c.next()>>>11,p=(c.next()>>>0)/4294967296,f=(d+p)/(1<<21);while(f===0);return f},h.int32=c.next,h.quick=h,u&&(typeof u=="object"&&r(u,c),h.state=function(){return r(c,{})}),h}t&&t.exports?t.exports=i:this.xorwow=i})(VI,n)})(fa)),fa.exports}var ma={exports:{}},UI=ma.exports,qp;function GI(){return qp||(qp=1,(function(n){(function(e,t,s){function o(a){var l=this;l.next=function(){var u=l.x,h=l.i,d,p;return d=u[h],d^=d>>>7,p=d^d<<24,d=u[h+1&7],p^=d^d>>>10,d=u[h+3&7],p^=d^d>>>3,d=u[h+4&7],p^=d^d<<7,d=u[h+7&7],d=d^d<<13,p^=d^d<<9,u[h]=p,l.i=h+1&7,p};function c(u,h){var d,p=[];if(h===(h|0))p[0]=h;else for(h=""+h,d=0;d<h.length;++d)p[d&7]=p[d&7]<<15^h.charCodeAt(d)+p[d+1&7]<<13;for(;p.length<8;)p.push(0);for(d=0;d<8&&p[d]===0;++d);for(d==8?p[7]=-1:p[d],u.x=p,u.i=0,d=256;d>0;--d)u.next()}c(l,a)}function r(a,l){return l.x=a.x.slice(),l.i=a.i,l}function i(a,l){a==null&&(a=+new Date);var c=new o(a),u=l&&l.state,h=function(){return(c.next()>>>0)/4294967296};return h.double=function(){do var d=c.next()>>>11,p=(c.next()>>>0)/4294967296,f=(d+p)/(1<<21);while(f===0);return f},h.int32=c.next,h.quick=h,u&&(u.x&&r(u,c),h.state=function(){return r(c,{})}),h}t&&t.exports?t.exports=i:this.xorshift7=i})(UI,n)})(ma)),ma.exports}var ga={exports:{}},HI=ga.exports,Kp;function jI(){return Kp||(Kp=1,(function(n){(function(e,t,s){function o(a){var l=this;l.next=function(){var u=l.w,h=l.X,d=l.i,p,f;return l.w=u=u+1640531527|0,f=h[d+34&127],p=h[d=d+1&127],f^=f<<13,p^=p<<17,f^=f>>>15,p^=p>>>12,f=h[d]=f^p,l.i=d,f+(u^u>>>16)|0};function c(u,h){var d,p,f,m,g,x=[],b=128;for(h===(h|0)?(p=h,h=null):(h=h+"\0",p=0,b=Math.max(b,h.length)),f=0,m=-32;m<b;++m)h&&(p^=h.charCodeAt((m+32)%h.length)),m===0&&(g=p),p^=p<<10,p^=p>>>15,p^=p<<4,p^=p>>>13,m>=0&&(g=g+1640531527|0,d=x[m&127]^=p+g,f=d==0?f+1:0);for(f>=128&&(x[(h&&h.length||0)&127]=-1),f=127,m=512;m>0;--m)p=x[f+34&127],d=x[f=f+1&127],p^=p<<13,d^=d<<17,p^=p>>>15,d^=d>>>12,x[f]=p^d;u.w=g,u.X=x,u.i=f}c(l,a)}function r(a,l){return l.i=a.i,l.w=a.w,l.X=a.X.slice(),l}function i(a,l){a==null&&(a=+new Date);var c=new o(a),u=l&&l.state,h=function(){return(c.next()>>>0)/4294967296};return h.double=function(){do var d=c.next()>>>11,p=(c.next()>>>0)/4294967296,f=(d+p)/(1<<21);while(f===0);return f},h.int32=c.next,h.quick=h,u&&(u.X&&r(u,c),h.state=function(){return r(c,{})}),h}t&&t.exports?t.exports=i:this.xor4096=i})(HI,n)})(ga)),ga.exports}var xa={exports:{}},qI=xa.exports,Xp;function KI(){return Xp||(Xp=1,(function(n){(function(e,t,s){function o(a){var l=this,c="";l.next=function(){var h=l.b,d=l.c,p=l.d,f=l.a;return h=h<<25^h>>>7^d,d=d-p|0,p=p<<24^p>>>8^f,f=f-h|0,l.b=h=h<<20^h>>>12^d,l.c=d=d-p|0,l.d=p<<16^d>>>16^f,l.a=f-h|0},l.a=0,l.b=0,l.c=-1640531527,l.d=1367130551,a===Math.floor(a)?(l.a=a/4294967296|0,l.b=a|0):c+=a;for(var u=0;u<c.length+20;u++)l.b^=c.charCodeAt(u)|0,l.next()}function r(a,l){return l.a=a.a,l.b=a.b,l.c=a.c,l.d=a.d,l}function i(a,l){var c=new o(a),u=l&&l.state,h=function(){return(c.next()>>>0)/4294967296};return h.double=function(){do var d=c.next()>>>11,p=(c.next()>>>0)/4294967296,f=(d+p)/(1<<21);while(f===0);return f},h.int32=c.next,h.quick=h,u&&(typeof u=="object"&&r(u,c),h.state=function(){return r(c,{})}),h}t&&t.exports?t.exports=i:this.tychei=i})(qI,n)})(xa)),xa.exports}var ba={exports:{}},XI=ba.exports,Yp;function YI(){return Yp||(Yp=1,(function(n){(function(e,t,s){var o=256,r=6,i=52,a="random",l=s.pow(o,r),c=s.pow(2,i),u=c*2,h=o-1,d;function p(y,C,v){var N=[];C=C==!0?{entropy:!0}:C||{};var T=x(g(C.entropy?[y,w(t)]:y??b(),3),N),S=new f(N),I=function(){for(var $=S.g(r),R=l,O=0;$<c;)$=($+O)*o,R*=o,O=S.g(1);for(;$>=u;)$/=2,R/=2,O>>>=1;return($+O)/R};return I.int32=function(){return S.g(4)|0},I.quick=function(){return S.g(4)/4294967296},I.double=I,x(w(S.S),t),(C.pass||v||function($,R,O,P){return P&&(P.S&&m(P,S),$.state=function(){return m(S,{})}),O?(s[a]=$,R):$})(I,T,"global"in C?C.global:this==s,C.state)}function f(y){var C,v=y.length,N=this,T=0,S=N.i=N.j=0,I=N.S=[];for(v||(y=[v++]);T<o;)I[T]=T++;for(T=0;T<o;T++)I[T]=I[S=h&S+y[T%v]+(C=I[T])],I[S]=C;(N.g=function($){for(var R,O=0,P=N.i,M=N.j,z=N.S;$--;)R=z[P=h&P+1],O=O*o+z[h&(z[P]=z[M=h&M+R])+(z[M]=R)];return N.i=P,N.j=M,O})(o)}function m(y,C){return C.i=y.i,C.j=y.j,C.S=y.S.slice(),C}function g(y,C){var v=[],N=typeof y,T;if(C&&N=="object")for(T in y)try{v.push(g(y[T],C-1))}catch{}return v.length?v:N=="string"?y:y+"\0"}function x(y,C){for(var v=y+"",N,T=0;T<v.length;)C[h&T]=h&(N^=C[h&T]*19)+v.charCodeAt(T++);return w(C)}function b(){try{var y;return d&&(y=d.randomBytes)?y=y(o):(y=new Uint8Array(o),(e.crypto||e.msCrypto).getRandomValues(y)),w(y)}catch{var C=e.navigator,v=C&&C.plugins;return[+new Date,e,v,e.screen,w(t)]}}function w(y){return String.fromCharCode.apply(0,y)}if(x(s.random(),t),n.exports){n.exports=p;try{d=$w}catch{}}else s["seed"+a]=p})(typeof self<"u"?self:XI,[],Math)})(ba)),ba.exports}var Ac,Zp;function ZI(){if(Zp)return Ac;Zp=1;var n=PI(),e=zI(),t=WI(),s=GI(),o=jI(),r=KI(),i=YI();return i.alea=n,i.xor128=e,i.xorwow=t,i.xorshift7=s,i.xor4096=o,i.tychei=r,Ac=i,Ac}var qh=ZI();class Gg{constructor(e,t,s,o,r){this.mean=e,this.stdDev=t,this.dtype=s,this.nextVal=NaN,this.truncated=o,this.truncated&&(this.upper=this.mean+this.stdDev*2,this.lower=this.mean-this.stdDev*2);const i=r||Math.random();this.random=qh.alea(i.toString())}nextValue(){if(!isNaN(this.nextVal)){const o=this.nextVal;return this.nextVal=NaN,o}let e,t,s=!1;for(;!s;){let o,r,i;do o=2*this.random()-1,r=2*this.random()-1,i=o*o+r*r;while(i>=1||i===0);const a=Math.sqrt(-2*Math.log(i)/i);e=this.mean+this.stdDev*o*a,t=this.mean+this.stdDev*r*a,(!this.truncated||this.isValidTruncated(e))&&(s=!0)}return(!this.truncated||this.isValidTruncated(t))&&(this.nextVal=this.convertValue(t)),this.convertValue(e)}convertValue(e){return this.dtype==null||this.dtype==="float32"?e:Math.round(e)}isValidTruncated(e){return e<=this.upper&&e>=this.lower}}class JI{constructor(e=0,t=1,s,o){if(this.canReturnFloat=()=>this.dtype==null||this.dtype==="float32",this.min=e,this.range=t-e,this.dtype=s,o==null&&(o=Math.random()),typeof o=="number"&&(o=o.toString()),!this.canReturnFloat()&&this.range<=1)throw new Error(`The difference between ${e} - ${t} <= 1 and dtype is not float`);this.random=qh.alea(o)}convertValue(e){return this.canReturnFloat()?e:Math.round(e)}nextValue(){return this.convertValue(this.min+this.range*this.random())}}function QI(n,e=0,t=1,s,o){if(Qn(n),s!=null&&s==="bool")throw new Error(`Unsupported data type ${s}`);const r=new Gg(e,t,s,!1,o),i=we(n,s);for(let a=0;a<i.values.length;a++)i.values[a]=r.nextValue();return i.toTensor()}const ek=L({randomNormal_:QI});function tk(n,e=0,t=1,s="float32",o){Qn(n);const r=we(n,s),i=new JI(e,t,null,o);for(let a=0;a<r.values.length;a++)r.values[a]=i.nextValue();return r.toTensor()}const Ri=L({randomUniform_:tk});function Cr(n,e,t=1,s="float32"){if(t===0)throw new Error("Cannot have a step of zero");const o={start:n,stop:e,step:t,dtype:s};return F.runKernel(bh,{},o)}function nk(n){const t={input:E(n,"input","real")};return F.runKernel(yh,t)}const Da=L({real_:nk});function sk(n){const t={x:E(n,"x","reciprocal")};return F.runKernel(li,t)}const ok=L({reciprocal_:sk});function rk(n){const t={x:E(n,"x","relu")};return F.runKernel(ci,t)}const uo=L({relu_:rk});function ik(n){const t={x:E(n,"x","relu6")};return F.runKernel(ui,t)}const Hg=L({relu6_:ik});function ak(n,e){const s={x:E(n,"x","reverse")},o={dims:e};return F.runKernel(Wl,s,o)}const to=L({reverse_:ak});function lk(n){const t={x:E(n,"x","round")};return F.runKernel(hi,t)}const jg=L({round_:lk});function ck(n){const t={x:E(n,"x","rsqrt","float32")};return F.runKernel(di,t)}const qg=L({rsqrt_:ck});function uk(n){const t={x:E(n,"x","selu")};return F.runKernel(pi,t)}const Kg=L({selu_:uk});function hk(n,e,t,s,o,r=[1,1],i="NHWC"){const a=E(n,"x","separableConv2d"),l=E(e,"depthwiseFilter","separableConv2d"),c=E(t,"pointwiseFilter","separableConv2d");let u=a,h=!1;if(a.rank===3&&(h=!0,u=_(a,[1,a.shape[0],a.shape[1],a.shape[2]])),i==="NCHW")throw new Error("separableConv2d currently does not support dataFormat NCHW; only NHWC is supported");k(u.rank===4,()=>`Error in separableConv2d: input must be rank 4, but got rank ${u.rank}.`),k(l.rank===4,()=>`Error in separableConv2d: depthwise filter must be rank 4, but got rank ${l.rank}.`),k(c.rank===4,()=>`Error in separableConv2d: pointwise filter must be rank 4, but got rank ${l.rank}.`),k(c.shape[0]===1,()=>`Error in separableConv2d: the first dimension of pointwise filter  must be 1, but got ${c.shape[0]}.`),k(c.shape[1]===1,()=>`Error in separableConv2d: the second dimension of pointwise filter must be 1, but got ${c.shape[1]}.`);const d=l.shape[2],p=l.shape[3];k(c.shape[2]===d*p,()=>`Error in separableConv2d: the third dimension of pointwise filter must be ${d*p}, but got ${c.shape[2]}.`);const f=Lh(u,l,s,o,i,r),g=Qs(f,c,1,"valid",i);return h?_(g,[g.shape[1],g.shape[2],g.shape[3]]):g}const Xg=L({separableConv2d_:hk});function dk(n){const t={x:E(n,"x","sign")};return F.runKernel(gi,t)}const pk=L({sign_:dk});function fk(n){const t={x:E(n,"x","sin","float32")};return F.runKernel(fi,t)}const Yg=L({sin_:fk});function mk(n){const t={x:E(n,"x","sinh")};return F.runKernel(mi,t)}const Zg=L({sinh_:mk});function gk(n,e,t){const s=E(n,"x","slice1d");return k(s.rank===1,()=>`slice1d expects a rank-1 tensor, but got a rank-${s.rank} tensor`),ze(s,[e],[t])}const Kh=L({slice1d_:gk});function xk(n,e,t){const s=E(n,"x","slice2d");return k(s.rank===2,()=>`slice2d expects a rank-2 tensor, but got a rank-${s.rank} tensor`),ze(s,e,t)}const Jg=L({slice2d_:xk});function bk(n,e,t){const s=E(n,"x","slice3d");return k(s.rank===3,()=>`slice3d expects a rank-3 tensor, but got a rank-${s.rank} tensor`),ze(s,e,t)}const Xh=L({slice3d_:bk});function yk(n,e,t){const s=E(n,"x","slice4d");return k(s.rank===4,()=>`slice4d expects a rank-4 tensor, but got a rank-${s.rank} tensor`),ze(s,e,t)}const Aa=L({slice4d_:yk});function wk(n,e=-1){const t=E(n,"logits","softmax","float32");if(e===-1&&(e=t.rank-1),e!==t.rank-1)throw Error(`Softmax along a non-last dimension is not yet supported. Logits was rank ${t.rank} and dim was ${e}`);const s={logits:t},o={dim:e};return F.runKernel(Kl,s,o)}const Yh=L({softmax_:wk});function Ck(n){k(n.dtype==="complex64",()=>`The dtype for tf.spectral.fft() must be complex64 but got ${n.dtype}.`);const e={input:n};return F.runKernel(ah,e)}const Qg=L({fft_:Ck});function $k(n){k(n.dtype==="complex64",()=>`The dtype for tf.spectral.ifft() must be complex64 but got ${n.dtype}.`);const e={input:n};return F.runKernel(uh,e)}const du=L({ifft_:$k});function vk(n){const e=n.shape[n.shape.length-1],t=n.size/e;let s;if(e<=2){const o=_(n,[t,e]);s=du(o)}else{const o=[t,2*(e-1)],r=_(Da(n),[t,e]),i=_(Bh(n),[t,e]),a=to(ze(r,[0,1],[t,e-2]),1),l=A(to(ze(i,[0,1],[t,e-2]),1),Ee(-1)),c=Mt([r,a],1),u=Mt([i,l],1),h=_(Do(c,u),[o[0],o[1]]);s=du(h)}if(s=Da(s),n.rank===3&&n.shape[0]!==0){const o=s,r=n.shape[0];s=_(s,[r,s.shape[0]/r,s.shape[1]]),o.dispose()}return s}const Ik=L({irfft_:vk});function kk(n,e,t=0){const o={x:E(n,"x","split")},r={numOrSizeSplits:e,axis:t};return F.runKernel(ql,o,r)}const Yt=L({split_:kk});function Sk(n,e){k(n.dtype==="float32",()=>`The dtype for rfft() must be real value but got ${n.dtype}`);let t=n.shape[n.shape.length-1];const s=n.size/t;let o;if(e!=null&&e<t){const f=n.shape.map(g=>0),m=n.shape.map(g=>g);m[n.shape.length-1]=e,o=ze(n,f,m),t=e}else if(e!=null&&e>t){const f=n.shape.map(m=>m);f[n.shape.length-1]=e-t,o=Mt([n,st(f)],n.shape.length-1),t=e}else o=n;const r=ke(o),i=_(Do(o,r),[s,t]),a=Qg(i),l=Math.floor(t/2)+1,c=Da(a),u=Bh(a),h=Yt(c,[l,t-l],c.shape.length-1),d=Yt(u,[l,t-l],u.shape.length-1),p=o.shape.slice();return p[o.shape.length-1]=l,_(Do(h[0],d[0]),p)}const Nk=L({rfft_:Sk});function Tk(n,e){let t=E(n,"a","squaredDifference"),s=E(e,"b","squaredDifference");[t,s]=Je(t,s),ge(t.shape,s.shape);const o={a:t,b:s},r={};return F.runKernel(wi,o,r)}const Ek=L({squaredDifference_:Tk});function Rk(n,e){const t=E(n,"x","squeeze","string_or_numeric");return _(t,$s(t.shape,e).newShape)}const Di=L({squeeze_:Rk});function Dk(n,e=0){const t=bg(n,"tensors","stack","string_or_numeric");k(t.length>=1,()=>"Pass at least one tensor to tf.stack"),t.length>0&&k(e<=t[0].rank,()=>"Axis must be <= rank of the tensor");const s=t,o={axis:e};return F.runKernel(_l,s,o)}const Yn=L({stack_:Dk});function Ak(n,e=0){const s={x:E(n,"x","step")},o={alpha:e};return F.runKernel(ki,s,o)}const Ai=L({step_:Ak});function Fk(n,e,t,s,o=0,r=0,i=0,a=0,l=0){const u={x:E(n,"x","stridedSlice","string_or_numeric")},h={begin:e,end:t,strides:s,beginMask:o,endMask:r,ellipsisMask:i,newAxisMask:a,shrinkAxisMask:l};return F.runKernel(Ih,u,h)}const Ok=L({stridedSlice_:Fk});function _k(n){const t={x:E(n,"x","tan","float32")};return F.runKernel($i,t)}const Lk=L({tan_:_k});function Ut(n,e){Pu(n);const t=Si(n,e);if(t.length!==1)throw new Error("tensor1d() requires values to be a flat/TypedArray");return Ni(n,null,t,e)}function fr(n,e,t){if(Pu(n),e!=null&&e.length!==2)throw new Error("tensor2d() requires shape to have two numbers");const s=Si(n,t);if(s.length!==2&&s.length!==1)throw new Error("tensor2d() requires values to be number[][] or flat/TypedArray");if(s.length===1&&e==null)throw new Error("tensor2d() requires shape to be provided when `values` are a flat/TypedArray");return Ni(n,e,s,t)}function Fa(n,e,t){if(Pu(n),e!=null&&e.length!==3)throw new Error("tensor3d() requires shape to have three numbers");const s=Si(n,t);if(s.length!==3&&s.length!==1)throw new Error("tensor3d() requires values to be number[][][] or flat/TypedArray");if(s.length===1&&e==null)throw new Error("tensor3d() requires shape to be provided when `values` are a flat array");return Ni(n,e,s,t)}function ho(n,e,t){const s=e.shape.length,o=s>1?e.shape[s-1]:1,r=t.length;let i=1;for(let h=o;h<r;++h)i*=t[h];const a=o<1?1:o,l=q(e.shape)/a,c=[...ce(t.slice(0,o)),1],u=q(t);return{sliceRank:o,numUpdates:l,sliceSize:i,strides:c,outputSize:u}}function Mk(n,e=1,t=!0){const s=E(n,"x","topk");if(s.rank===0)throw new Error("topk() expects the input to be of rank 1 or higher");const o=s.shape[s.shape.length-1];if(e<0)throw new Error(`'k' passed to topk() must be >= 0 but got ${e}`);if(e>o)throw new Error(`'k' passed to topk() must be <= the last dimension (${o}) but got ${e}`);const r={x:s},i={k:e,sorted:t},[a,l]=F.runKernel(kh,r,i);return{values:a,indices:l}}const Pk=L({topk_:Mk});function Bk(n,e=0,t=1,s,o){if(Qn(n),s!=null&&s==="bool")throw new Error("Unsupported data type $ { dtype }");const r=new Gg(e,t,s,!0,o),i=we(n,s);for(let a=0;a<i.values.length;a++)i.values[a]=r.nextValue();return i.toTensor()}const ex=L({truncatedNormal_:Bk});function zk(n,e=0){const t=E(n,"x","unique","string_or_numeric");k(t.rank>0,()=>"The input tensor must be at least 1D");const s={x:t},o={axis:e},[r,i]=F.runKernel(Nh,s,o);return{values:r,indices:i}}const Vk=L({unique_:zk});function Wk(n,e,t){const s=E(n,"x","unsortedSegmentSum"),o=E(e,"segmentIds","unsortedSegmentSum","int32");k(Eo(t),()=>"numSegments must be of dtype int");const r={x:s,segmentIds:o},i={numSegments:t};return F.runKernel(Yl,r,i)}const tx=L({unsortedSegmentSum_:Wk});function Uk(n,e=0){const t=E(n,"x","unstack","string_or_numeric");k(e>=-t.shape.length&&e<t.shape.length,()=>`Axis = ${e} is not in [-${t.shape.length}, ${t.shape.length})`);const s={value:t},o={axis:e};return F.runKernel(Xl,s,o)}const no=L({unstack_:Uk});function Gk(n,e=!0,t,s){return F.makeVariable(n,e,t,s)}function nx(n,e){const t=[];for(let r=0;r<e.length;r++)e[r]&&t.push(r);const s=we(n,"int32"),o=we([t.length,n.length],"int32");for(let r=0;r<t.length;r++){const i=s.indexToLoc(t[r]),a=r*n.length;o.values.set(i,a)}return o.toTensor()}function Hk(n,e,t){const s=E(n,"x","transpose");if(e==null&&(e=s.shape.map((i,a)=>a).reverse()),k(s.rank===e.length,()=>`Error in transpose: rank of input ${s.rank} must match length of perm ${e}.`),e.forEach(i=>{k(i>=0&&i<s.rank,()=>`All entries in 'perm' must be between 0 and ${s.rank-1} but got ${e}`)}),s.rank<=1)return s.clone();const o={x:s},r={perm:e};return s.dtype==="complex64"?V(()=>{let i=Da(s),a=Bh(s);return i=F.runKernel(ko,{x:i},r),a=F.runKernel(ko,{x:a},r),t&&(a=Ze(a)),Do(i,a)}):F.runKernel(ko,o,r)}const Ie=L({transpose_:Hk});function jk(n,e){if(e==null)return n.shape.slice();if(Re(n.shape,e))return e;if(n.shape.length===e.length){const t=[];for(let s=0;s<n.shape.length;s++)e[s]==null&&n.shape[s]!=null?t.push(n.shape[s]):t.push(e[s]);return t}return e}function qk(n,e,t,s){const o=E(n,"x","dropout");if(k(o.dtype==="float32",()=>`x has to be a floating point tensor since it's going to be scaled, but got a ${o.dtype} tensor instead.`),k(e>=0&&e<1,()=>`rate must be a float in the range [0, 1), but got ${e}.`),e===0)return n instanceof rt?o.clone():o;const r=jk(o,t),i=1-e,a=he(rc(Q(Ri(r,0,1,"float32",s),i)),i);return A(o,a)}const Kk=L({dropout_:qk});function Xk(n,e,t,s,o,r="NHWC",i){let a=n;n.rank===3&&(a=_(n,[1,n.shape[0],n.shape[1],n.shape[2]]));let l=e;l.rank===3&&(l=_(e,[1,e.shape[0],e.shape[1],e.shape[2]])),k(a.rank===4,()=>`Error in conv2dDerFilter: input must be rank 4, but got shape ${a.shape}.`),k(l.rank===4,()=>`Error in conv2dDerFilter: dy must be rank 4, but got shape ${l.shape}.`),k(t.length===4,()=>`Error in conv2dDerFilter: filterShape must be length 4, but got ${t}.`);const c=r==="NHWC"?a.shape[3]:a.shape[1],u=r==="NHWC"?l.shape[3]:l.shape[1];k(c===t[2],()=>`Error in conv2dDerFilter: depth of input ${c}) must match input depth in filter (${t[2]}.`),k(u===t[3],()=>`Error in conv2dDerFilter: depth of dy (${u}) must match output depth for filter (${t[3]}).`),zt("conv2dDerFilter",o,i);const h={x:a,dy:l},d={strides:s,pad:o,dataFormat:r,dimRoundingMode:i,filterShape:t};return F.runKernel(Yu,h,d)}const Zh=L({conv2DBackpropFilter_:Xk});function Jh(n,e,t){if(t==null||t==="linear")return n;if(t==="relu")return A(n,Ai(e));throw new Error(`Cannot compute gradient for fused activation ${t}.`)}function Qh(n,e){let t=e;const s=ut(n.shape,e.shape);return s.length>0&&(t=ue(t,s)),_(t,n.shape)}function ed(n,e,t,s){if(e==="linear")return n;if(e==="relu")return uo(n);if(e==="elu")return sc(n);if(e==="relu6")return Hg(n);if(e==="prelu")return jh(n,t);if(e==="leakyrelu")return zh(n,s);if(e==="sigmoid")return Uo(n);throw new Error(`Unknown fused activation ${e}.`)}const td=(n,e)=>!(n>0)||e==="linear";function Yk({x:n,filter:e,strides:t,pad:s,dataFormat:o="NHWC",dilations:r=[1,1],dimRoundingMode:i,bias:a,activation:l="linear",preluActivationWeights:c,leakyreluAlpha:u}){if(l=l||"linear",td(F.state.gradientDepth,l)===!1){k(o==="NHWC",()=>`Error in fused conv2d: got dataFormat of ${o} but only NHWC is currently supported for the case of gradient depth is 0 and the activation is not linear.`);let v=Qs(n,e,t,s,o,r,i);return a!=null&&(v=Q(v,a)),ed(v,l,c,u)}const h=E(n,"x","conv2d","float32"),d=E(e,"filter","conv2d","float32");let p=h,f=!1;h.rank===3&&(f=!0,p=_(h,[1,h.shape[0],h.shape[1],h.shape[2]])),k(p.rank===4,()=>`Error in fused conv2d: input must be rank 4, but got rank ${p.rank}.`),k(d.rank===4,()=>`Error in fused conv2d: filter must be rank 4, but got rank ${d.rank}.`),zt("fused conv2d",s,i);const m=o==="NHWC"?p.shape[3]:p.shape[1];k(d.shape[2]===m,()=>`Error in conv2d: depth of input (${m}) must match input depth for filter ${d.shape[2]}.`),k(kt(t,r),()=>`Error in conv2D: Either strides or dilations must be 1. Got strides ${t} and dilations '${r}'`);const g=yt(p.shape,d.shape,t,r,s,i);let x;a!=null&&(x=E(a,"bias","fused conv2d"),[x]=Je(x,h),o==="NHWC"?ge(g.outShape,x.shape):(k(x.shape.length<=1,()=>`Error in fused conv2d: only supports scalar or 1-D Tensor bias for NCHW format but got the bias of rank-${x.shape.length}.`),k(x.shape.length===0||x.shape[0]===g.outChannels||x.shape[0]===1,()=>`Error in fused conv2d: bias shape (${x.shape}) is not compatible with the number of output channels (${g.outChannels})`)));let b;if(c!=null){const v=c.shape;if(k(v.length<=1||v.length===3,()=>`Error in fused conv2d: only supports scalar, 1-D Tensor or 3-D Tensor PReLU activation weights but got a tensor of rank-${v.length}.`),v.length===1)k(v[0]===1||v[0]===g.outChannels,()=>`Error in fused conv2d: PReLU activation weights (${v}) is not compatible with the number of output channels (${g.outChannels}).`);else if(v.length===3)try{ge(v,g.outShape)}catch{const T=`Error in fused conv2d: PReLU activation weights (${v}) is not compatible with the output shape of the conv2d (${g.outShape}).`;throw Error(T)}b=E(c,"prelu weights","fused conv2d")}const w=(v,N)=>{k(o==="NHWC",()=>`Error in gradient of fused conv2D: got dataFormat of ${o} but only NHWC is currently supported.`);const[T,S,I,$]=N,R=Jh(v,I,l);k(Zs(r),()=>`Error in gradient of fused conv2D: dilation rates greater than 1 are not yet supported in gradients. Got dilations '${r}'`);const O=Oh(S.shape,R,T,t,s),P=Zh(S,R,T.shape,t,s),M=[O,P];if($!=null){const z=Qh($,R);M.push(z)}return M},y={x:p,filter:d,bias:x,preluActivationWeights:b},C={strides:t,pad:s,dataFormat:o,dilations:r,dimRoundingMode:i,activation:l,leakyreluAlpha:u};return a==null?Fo((N,T,S)=>{let I=F.runKernel(ka,y,C);return S([T,N,I]),f&&(I=_(I,[I.shape[1],I.shape[2],I.shape[3]])),{value:I,gradFunc:w}})(p,d):Fo((N,T,S,I)=>{let $=F.runKernel(ka,y,C);return I([T,N,$,S]),f&&($=_($,[$.shape[1],$.shape[2],$.shape[3]])),{value:$,gradFunc:w}})(p,d,x)}const Zk=L({fusedConv2d_:Yk});function Jk(n,e,t,s,o,r=[1,1],i){let a=n;n.rank===3&&(a=_(n,[1,n.shape[0],n.shape[1],n.shape[2]]));let l=e;l.rank===3&&(l=_(e,[1,e.shape[0],e.shape[1],e.shape[2]]));const c={x:a,dy:l},u={strides:s,pad:o,dimRoundingMode:i,dilations:r,filterShape:t};return F.runKernel(sh,c,u)}const Qk=L({depthwiseConv2dNativeBackpropFilter_:Jk});function eS(n,e,t,s,o,r=[1,1],i){let a=e,l=!1;e.rank===3&&(l=!0,a=_(e,[1,e.shape[0],e.shape[1],e.shape[2]]));const c={dy:a,filter:t},u={strides:s,pad:o,dimRoundingMode:i,dilations:r,inputShape:n},h=F.runKernel(oh,c,u);return l?_(h,[h.shape[1],h.shape[2],h.shape[3]]):h}const tS=L({depthwiseConv2dNativeBackpropInput_:eS});function nS({a:n,b:e,transposeA:t=!1,transposeB:s=!1,bias:o,activation:r="linear",preluActivationWeights:i,leakyreluAlpha:a=.2}){if(td(F.state.gradientDepth,r)===!1){let $=Te(n,e,t,s);return o!=null&&($=Q($,o)),ed($,r,i,a)}let l=E(n,"a","fused matMul"),c=E(e,"b","fused matMul");[l,c]=Je(l,c);const u=t?l.shape[l.rank-2]:l.shape[l.rank-1],h=s?c.shape[c.rank-1]:c.shape[c.rank-2],d=t?l.shape[l.rank-1]:l.shape[l.rank-2],p=s?c.shape[c.rank-2]:c.shape[c.rank-1],f=l.shape.slice(0,-2),m=c.shape.slice(0,-2),g=q(f),x=q(m);k(u===h,()=>`Error in fused matMul: inner shapes (${u}) and (${h}) of Tensors with shapes ${l.shape} and ${c.shape} and transposeA=${t} and transposeB=${s} must match.`);const w=ge(l.shape.slice(0,-2),c.shape.slice(0,-2)).concat([d,p]),y=t?_(l,[g,u,d]):_(l,[g,d,u]),C=s?_(c,[x,p,h]):_(c,[x,h,p]);let v;o!=null&&(v=E(o,"bias","fused matMul"),[v]=Je(v,l),ge(w,v.shape));let N;i!=null&&(N=E(i,"prelu weights","fused matMul"));const T=($,R)=>{const[O,P,M,z]=R,H=Jh(_($,M.shape),M,r);let U,j;if(!t&&!s?(U=Te(H,P,!1,!0),j=Te(O,H,!0,!1)):!t&&s?(U=Te(H,P,!1,!1),j=Te(H,O,!0,!1)):t&&!s?(U=Te(P,H,!1,!0),j=Te(O,H,!1,!1)):(U=Te(P,H,!0,!0),j=Te(H,O,!0,!0)),o!=null){const K=Qh(z,H);return[U,j,K]}else return[U,j]},S={a:y,b:C,bias:v,preluActivationWeights:N},I={transposeA:t,transposeB:s,activation:r,leakyreluAlpha:a};return o==null?Fo((R,O,P)=>{const M=F.runKernel(Ia,S,I);return P([R,O,M]),{value:_(M,w),gradFunc:T}})(y,C):Fo((R,O,P,M)=>{const z=F.runKernel(Ia,S,I);return M([R,O,z,P]),{value:_(z,w),gradFunc:T}})(y,C,v)}const Jp=L({fusedMatMul_:nS});function sS(n,e,t,s,o="bilinear",r=0){const i=E(n,"image","cropAndResize"),a=E(e,"boxes","cropAndResize","float32"),l=E(t,"boxInd","cropAndResize","int32"),c=a.shape[0];k(i.rank===4,()=>`Error in cropAndResize: image must be rank 4,but got rank ${i.rank}.`),k(a.rank===2&&a.shape[1]===4,()=>`Error in cropAndResize: boxes must be have size [${c},4] but had shape ${a.shape}.`),k(l.rank===1&&l.shape[0]===c,()=>`Error in cropAndResize: boxInd must be have size [${c}] but had shape ${a.shape}.`),k(s.length===2,()=>`Error in cropAndResize: cropSize must be of length 2, but got length ${s.length}.`),k(s[0]>=1&&s[1]>=1,()=>`cropSize must be atleast [1,1], but was ${s}`),k(o==="bilinear"||o==="nearest",()=>`method must be bilinear or nearest, but was ${o}`);const u={image:i,boxes:a,boxInd:l},h={method:o,extrapolationValue:r,cropSize:s};return F.runKernel(eh,u,h)}const oS=L({cropAndResize_:sS});function rS(n){const e=E(n,"image","flipLeftRight","float32");k(e.rank===4,()=>`Error in flipLeftRight: image must be rank 4,but got rank ${e.rank}.`);const t={image:e};return F.runKernel(ch,t,{})}const iS=L({flipLeftRight_:rS});function aS(n){const e=E(n,"image","grayscaleToRGB"),t=e.rank-1,s=e.shape[t];k(e.rank>=2,()=>`Error in grayscaleToRGB: images must be at least rank 2, but got rank ${e.rank}.`),k(s===1,()=>`Error in grayscaleToRGB: last dimension of a grayscale image should be size 1, but got size ${s}.`);const o=new Array(e.rank);return o.fill(1,0,t),o[t]=3,xn(e,o)}const lS=L({grayscaleToRGB_:aS});function cS(n){const e=E(n,"image","RGBToGrayscale"),t=e.rank-1,s=e.shape[t];k(e.rank>=2,()=>`Error in RGBToGrayscale: images must be at least rank 2, but got rank ${e.rank}.`),k(s===3,()=>`Error in RGBToGrayscale: last dimension of an RGB image should be size 3, but got size ${s}.`);const o=e.dtype,r=oe(e,"float32"),i=Ut([.2989,.587,.114]);let a;switch(e.rank){case 2:a=or("ij,j->i",r,i);break;case 3:a=or("ijk,k->ij",r,i);break;case 4:a=or("ijkl,l->ijk",r,i);break;case 5:a=or("ijklm,m->ijkl",r,i);break;case 6:a=or("ijklmn,n->ijklm",r,i);break;default:throw new Error("Not a valid tensor rank.")}return a=_t(a,-1),oe(a,o)}const uS=L({rgbToGrayscale_:cS});function hS(n,e,t=0,s=.5){const o=E(n,"image","rotateWithOffset","float32");k(o.rank===4,()=>`Error in rotateWithOffset: image must be rank 4,but got rank ${o.rank}.`);const r={image:o},i={radians:e,fillValue:t,center:s};return F.runKernel(Th,r,i)}const dS=L({rotateWithOffset_:hS});function Ho(n,e,t,s,o,r){s==null&&(s=.5),o==null&&(o=Number.NEGATIVE_INFINITY),r==null&&(r=0);const i=n.shape[0];return t=Math.min(t,i),k(0<=s&&s<=1,()=>`iouThreshold must be in [0, 1], but was '${s}'`),k(n.rank===2,()=>`boxes must be a 2D tensor, but was of rank '${n.rank}'`),k(n.shape[1]===4,()=>`boxes must have 4 columns, but 2nd dimension was ${n.shape[1]}`),k(e.rank===1,()=>"scores must be a 1D tensor"),k(e.shape[0]===i,()=>`scores has incompatible shape with boxes. Expected ${i}, but was ${e.shape[0]}`),k(0<=r&&r<=1,()=>`softNmsSigma must be in [0, 1], but was '${r}'`),{maxOutputSize:t,iouThreshold:s,scoreThreshold:o,softNmsSigma:r}}function pS(n,e,t,s=.5,o=Number.NEGATIVE_INFINITY){const r=E(n,"boxes","nonMaxSuppression","float32"),i=E(e,"scores","nonMaxSuppression","float32"),a=Ho(r,i,t,s,o);t=a.maxOutputSize,s=a.iouThreshold,o=a.scoreThreshold;const l={maxOutputSize:t,iouThreshold:s,scoreThreshold:o};return F.runKernel(mh,{boxes:r,scores:i},l)}const fS=L({nonMaxSuppression_:pS});function mS(n,e,t){const s=gS(n,e,t),o=s<0?-(s+1):s;n.splice(o,0,e)}function gS(n,e,t){return bS(n,e,t||xS)}function xS(n,e){return n>e?1:n<e?-1:0}function bS(n,e,t){let s=0,o=n.length,r=0,i=!1;for(;s<o;){r=s+(o-s>>>1);const a=t(e,n[r]);a>0?s=r+1:(o=r,i=!a)}return i?s:-s-1}function nd(n,e,t,s,o){return rd(n,e,t,s,o,0)}function sd(n,e,t,s,o,r){return rd(n,e,t,s,o,0,!1,r,!0)}function od(n,e,t,s,o,r){return rd(n,e,t,s,o,r,!0)}function rd(n,e,t,s,o,r,i=!1,a=!1,l=!1){const c=[];for(let g=0;g<e.length;g++)e[g]>o&&c.push({score:e[g],boxIndex:g,suppressBeginIndex:0});c.sort(Qp);const u=r>0?-.5/r:0,h=[],d=[];for(;h.length<t&&c.length>0;){const g=c.pop(),{score:x,boxIndex:b,suppressBeginIndex:w}=g;if(x<o)break;let y=!1;for(let C=h.length-1;C>=w;--C){const v=yS(n,b,h[C]);if(v>=s){y=!0;break}if(g.score=g.score*wS(s,u,v),g.score<=o)break}g.suppressBeginIndex=h.length,y||(g.score===x?(h.push(b),d.push(g.score)):g.score>o&&mS(c,g,Qp))}const p=h.length,f=t-p;a&&f>0&&(h.push(...new Array(f).fill(0)),d.push(...new Array(f).fill(0)));const m={selectedIndices:h};return i&&(m.selectedScores=d),l&&(m.validOutputs=p),m}function yS(n,e,t){const s=n.subarray(e*4,e*4+4),o=n.subarray(t*4,t*4+4),r=Math.min(s[0],s[2]),i=Math.min(s[1],s[3]),a=Math.max(s[0],s[2]),l=Math.max(s[1],s[3]),c=Math.min(o[0],o[2]),u=Math.min(o[1],o[3]),h=Math.max(o[0],o[2]),d=Math.max(o[1],o[3]),p=(a-r)*(l-i),f=(h-c)*(d-u);if(p<=0||f<=0)return 0;const m=Math.max(r,c),g=Math.max(i,u),x=Math.min(a,h),b=Math.min(l,d),w=Math.max(x-m,0)*Math.max(b-g,0);return w/(p+f-w)}function wS(n,e,t){const s=Math.exp(e*t*t);return t<=n?s:0}function Qp(n,e){return n.score-e.score||n.score===e.score&&e.boxIndex-n.boxIndex}async function CS(n,e,t,s=.5,o=Number.NEGATIVE_INFINITY){const r=E(n,"boxes","nonMaxSuppressionAsync"),i=E(e,"scores","nonMaxSuppressionAsync"),a=Ho(r,i,t,s,o);t=a.maxOutputSize,s=a.iouThreshold,o=a.scoreThreshold;const l=await Promise.all([r.data(),i.data()]),c=l[0],u=l[1],{selectedIndices:h}=nd(c,u,t,s,o);return r!==n&&r.dispose(),i!==e&&i.dispose(),Ut(h,"int32")}const $S=CS;function vS(n,e,t,s=.5,o=Number.NEGATIVE_INFINITY,r=0){const i=E(n,"boxes","nonMaxSuppression"),a=E(e,"scores","nonMaxSuppression"),l=Ho(i,a,t,s,o,r);t=l.maxOutputSize,s=l.iouThreshold,o=l.scoreThreshold,r=l.softNmsSigma;const c={boxes:i,scores:a},u={maxOutputSize:t,iouThreshold:s,scoreThreshold:o,softNmsSigma:r},h=F.runKernel(xh,c,u);return{selectedIndices:h[0],selectedScores:h[1]}}const IS=L({nonMaxSuppressionWithScore_:vS});async function kS(n,e,t,s=.5,o=Number.NEGATIVE_INFINITY,r=0){const i=E(n,"boxes","nonMaxSuppressionAsync"),a=E(e,"scores","nonMaxSuppressionAsync"),l=Ho(i,a,t,s,o,r);t=l.maxOutputSize,s=l.iouThreshold,o=l.scoreThreshold,r=l.softNmsSigma;const c=await Promise.all([i.data(),a.data()]),u=c[0],h=c[1],{selectedIndices:d,selectedScores:p}=od(u,h,t,s,o,r);return i!==n&&i.dispose(),a!==e&&a.dispose(),{selectedIndices:Ut(d,"int32"),selectedScores:Ut(p)}}const SS=kS;function NS(n,e,t,s=.5,o=Number.NEGATIVE_INFINITY,r=!1){const i=E(n,"boxes","nonMaxSuppression"),a=E(e,"scores","nonMaxSuppression"),l=Ho(i,a,t,s,o,null),c=l.maxOutputSize,u=l.iouThreshold,h=l.scoreThreshold,d={boxes:i,scores:a},p={maxOutputSize:c,iouThreshold:u,scoreThreshold:h,padToMaxOutputSize:r},f=F.runKernel(gh,d,p);return{selectedIndices:f[0],validOutputs:f[1]}}const TS=L({nonMaxSuppressionPadded_:NS});async function ES(n,e,t,s=.5,o=Number.NEGATIVE_INFINITY,r=!1){const i=E(n,"boxes","nonMaxSuppressionAsync"),a=E(e,"scores","nonMaxSuppressionAsync"),l=Ho(i,a,t,s,o,null),c=l.maxOutputSize,u=l.iouThreshold,h=l.scoreThreshold,[d,p]=await Promise.all([i.data(),a.data()]),{selectedIndices:f,validOutputs:m}=sd(d,p,c,u,h,r);return i!==n&&i.dispose(),a!==e&&a.dispose(),{selectedIndices:Ut(f,"int32"),validOutputs:Ee(m,"int32")}}const RS=ES;function DS(n,e,t=!1,s=!1){const o=E(n,"images","resizeBilinear");k(o.rank===3||o.rank===4,()=>`Error in resizeBilinear: x must be rank 3 or 4, but got rank ${o.rank}.`),k(e.length===2,()=>`Error in resizeBilinear: new shape must 2D, but got shape ${e}.`),k(s===!1||t===!1,()=>"Error in resizeBilinear: If halfPixelCenters is true, alignCorners must be false.");let r=o,i=!1;o.rank===3&&(i=!0,r=_(o,[1,o.shape[0],o.shape[1],o.shape[2]]));const a={images:r},l={alignCorners:t,halfPixelCenters:s,size:e},c=F.runKernel(Vl,a,l);return i?_(c,[c.shape[1],c.shape[2],c.shape[3]]):c}const sx=L({resizeBilinear_:DS});function AS(n,e,t=!1,s=!1){const o=E(n,"images","resizeNearestNeighbor");k(o.rank===3||o.rank===4,()=>`Error in resizeNearestNeighbor: x must be rank 3 or 4, but got rank ${o.rank}.`),k(e.length===2,()=>`Error in resizeNearestNeighbor: new shape must 2D, but got shape ${e}.`),k(o.dtype==="float32"||o.dtype==="int32",()=>"`images` must have `int32` or `float32` as dtype"),k(s===!1||t===!1,()=>"Error in resizeNearestNeighbor: If halfPixelCenters is true, alignCorners must be false.");let r=o,i=!1;o.rank===3&&(i=!0,r=_(o,[1,o.shape[0],o.shape[1],o.shape[2]]));const a={images:r},l={alignCorners:t,halfPixelCenters:s,size:e},c=F.runKernel(zl,a,l);return i?_(c,[c.shape[1],c.shape[2],c.shape[3]]):c}const ox=L({resizeNearestNeighbor_:AS});function FS(n,e="binary",t=!1,s=.5){const o=E(n,"image","threshold"),r=.2989,i=.587,a=.114,l=o.shape[0]*o.shape[1];let c=A(Ut([s]),255),u,h,d,p;if(k(o.rank===3,()=>`Error in threshold: image must be rank 3,but got rank ${o.rank}.`),k(o.shape[2]===3||o.shape[2]===1,()=>`Error in threshold: image color channel must be equal to 3 or 1but got ${o.shape[2]}.`),k(o.dtype==="int32"||o.dtype==="float32",()=>`Error in dtype: image dtype must be int32 or float32,but got dtype ${o.dtype}.`),k(e==="otsu"||e==="binary",()=>`Method must be binary or otsu, but was ${e}`),o.shape[2]===3){[u,h,d]=Yt(o,[1,1,1],-1);const g=A(u,r),x=A(h,i),b=A(d,a);p=Q(Q(g,x),b)}else p=n;if(e==="otsu"){const g=O$(oe(jg(p),"int32"),yg([]),256);c=OS(g,l)}const f=t?Go(p,c):Jt(p,c);return oe(A(f,255),"int32")}function OS(n,e){let t=Ut([-1]),s=Ut([0]),o=Ut([0]),r,i,a,l,c,u;for(let h=0;h<n.size-1;h++){r=ze(n,0,h+1),i=ze(n,h+1),c=he(ue(r),e),u=he(ue(i),e);const d=ue(A(r,Cr(0,r.size)));a=he(d,ue(r));const p=nc(i.shape,r.size),f=Q(Cr(0,i.size),p),m=A(i,f);l=he(ue(m),ue(i));const g=fe(a,l),x=fe(a,l),b=A(c,u);o=A(A(b,g),x);const w=Jt(o,s);s=Dt(w,o,s),t=Dt(w,Ut([h]),t)}return t}const _S=L({threshold_:FS});function LS(n,e,t="nearest",s="constant",o=0,r){const i=E(n,"image","transform","float32"),a=E(e,"transforms","transform","float32");k(i.rank===4,()=>`Error in transform: image must be rank 4,but got rank ${i.rank}.`),k(a.rank===2&&(a.shape[0]===i.shape[0]||a.shape[0]===1)&&a.shape[1]===8,()=>"Error in transform: Input transform should be batch x 8 or 1 x 8"),k(r==null||r.length===2,()=>`Error in transform: outputShape must be [height, width] or null, but got ${r}.`);const l={image:i,transforms:a},c={interpolation:t,fillMode:s,fillValue:o,outputShape:r};return F.runKernel(Sh,l,c)}const MS=L({transform_:LS});function PS(n,e,t){const s=E(n,"a","bandPart");k(s.rank>=2,()=>`bandPart(): Rank must be at least 2, got ${s.rank}.`);const o=s.shape,[r,i]=s.shape.slice(-2);let a,l;typeof e=="number"?(k(e%1===0,()=>`bandPart(): numLower must be an integer, got ${e}.`),k(e<=r,()=>`bandPart(): numLower (${e}) must not be greater than the number of rows (${r}).`),a=E(e<0?r:e,"numLower","bandPart")):(k(e.dtype==="int32",()=>"bandPart(): numLower's dtype must be an int32."),a=Dt(Ea(e,0),r,wr(e,r))),typeof t=="number"?(k(t%1===0,()=>`bandPart(): numUpper must be an integer, got ${t}.`),k(t<=i,()=>`bandPart(): numUpper (${t}) must not be greater than the number of columns (${i}).`),l=E(t<0?i:t,"numUpper","bandPart")):(k(t.dtype==="int32",()=>"bandPart(): numUpper's dtype must be an int32."),l=Dt(Ea(t,0),i,wr(t,i)));const c=_(Cr(0,r,1,"int32"),[-1,1]),u=Cr(0,i,1,"int32"),h=fe(c,u),d=Xn(Go(h,a),co(h,Ze(l))),p=st([r,i],s.dtype);return _(Yn(no(_(s,[-1,r,i])).map(f=>Dt(d,f,p))),o)}const BS=L({bandPart_:PS});function zS(n){let e;if(Array.isArray(n)){e=!1,k(n!=null&&n.length>0,()=>"Gram-Schmidt process: input must not be null, undefined, or empty");const o=n[0].shape[0];for(let r=1;r<n.length;++r)k(n[r].shape[0]===o,()=>`Gram-Schmidt: Non-unique lengths found in the input vectors: (${n[r].shape[0]} vs. ${o})`)}else e=!0,n=Yt(n,n.shape[0],0).map(o=>Di(o,[0]));k(n.length<=n[0].shape[0],()=>`Gram-Schmidt: Number of vectors (${n.length}) exceeds number of dimensions (${n[0].shape[0]}).`);const t=[],s=n;for(let o=0;o<n.length;++o)t.push(F.tidy(()=>{let r=s[o];if(o>0)for(let i=0;i<o;++i){const a=A(ue(A(t[i],r)),t[i]);r=fe(r,a)}return he(r,oc(r,"euclidean"))}));return e?Yn(t,0):t}const VS=L({gramSchmidt_:zS});function WS(n,e=!1){if(k(n.rank>=2,()=>`qr() requires input tensor to have a rank >= 2, but got rank ${n.rank}`),n.rank===2)return ef(n,e);{const t=n.shape.slice(0,n.shape.length-2).reduce((l,c)=>l*c),s=no(_(n,[t,n.shape[n.shape.length-2],n.shape[n.shape.length-1]]),0),o=[],r=[];s.forEach(l=>{const[c,u]=ef(l,e);o.push(c),r.push(u)});const i=_(Yn(o,0),n.shape),a=_(Yn(r,0),n.shape);return[i,a]}}function ef(n,e=!1){return F.tidy(()=>{k(n.shape.length===2,()=>`qr2d() requires a 2D Tensor, but got a ${n.shape.length}D Tensor.`);const t=n.shape[0],s=n.shape[1];let o=Pg(t),r=Gs(n);const i=fr([[1]],[1,1]);let a=Gs(i);const l=t>=s?s:t;for(let c=0;c<l;++c){const u=r,h=a,d=o;[a,r,o]=F.tidy(()=>{const p=ze(r,[c,c],[t-c,1]),f=oc(p),m=ze(r,[c,c],[1,1]),g=Dt(Jt(m,0),fr([[-1]]),fr([[1]])),x=fe(m,A(g,f)),b=he(p,x);b.shape[0]===1?a=Gs(i):a=Mt([i,ze(b,[1,0],[b.shape[0]-1,b.shape[1]])],0);const w=Ze(he(Te(g,x),f)),y=ze(r,[c,0],[t-c,s]),C=A(w,a),v=Ie(a);if(c===0)r=fe(y,Te(C,Te(v,y)));else{const S=fe(y,Te(C,Te(v,y)));r=Mt([ze(r,[0,0],[c,s]),S],0)}const N=Ie(C),T=ze(o,[0,c],[t,o.shape[1]-c]);if(c===0)o=fe(T,Te(Te(T,a),N));else{const S=fe(T,Te(Te(T,a),N));o=Mt([ze(o,[0,0],[t,c]),S],1)}return[a,r,o]}),ve([u,h,d])}return!e&&t>s&&(o=ze(o,[0,0],[t,s]),r=ze(r,[0,0],[s,s])),[o,r]})}const US=L({qr_:WS});const qn={flipLeftRight:iS,grayscaleToRGB:lS,resizeNearestNeighbor:ox,resizeBilinear:sx,rgbToGrayscale:uS,rotateWithOffset:dS,cropAndResize:oS,nonMaxSuppression:fS,nonMaxSuppressionAsync:$S,nonMaxSuppressionWithScore:IS,nonMaxSuppressionWithScoreAsync:SS,nonMaxSuppressionPadded:TS,nonMaxSuppressionPaddedAsync:RS,threshold:_S,transform:MS},GS={bandPart:BS,gramSchmidt:VS,qr:US};const HS=new Map,jS=new Map;class jo{getClassName(){return this.constructor.className}static fromConfig(e,t){return new e(t)}}class sn{constructor(){this.classNameMap={}}static getMap(){return sn.instance==null&&(sn.instance=new sn),sn.instance}static register(e){sn.getMap().classNameMap[e.className]=[e,e.fromConfig]}}function Y(n,e,t){k(n.className!=null,()=>"Class being registered does not have the static className property defined."),k(typeof n.className=="string",()=>"className is required to be a string, but got type "+typeof n.className),k(n.className.length>0,()=>"Class being registered has an empty-string as its className, which is disallowed."),typeof e>"u"&&(e="Custom"),typeof t>"u"&&(t=n.className);const s=t,o=e+">"+s;return sn.register(n),HS.set(o,n),jS.set(n,o),n}class Es extends jo{minimize(e,t=!1,s){const{value:o,grads:r}=this.computeGradients(e,s);if(s!=null){const i=s.map(a=>({name:a.name,tensor:r[a.name]}));this.applyGradients(i)}else this.applyGradients(r);return ve(r),t?o:(o.dispose(),null)}get iterations(){return this.iterations_==null&&(this.iterations_=0),this.iterations_}incrementIterations(){this.iterations_=this.iterations+1}computeGradients(e,t){return tI(e,t)}dispose(){this.iterations_!=null&&ve(this.iterations_)}async saveIterations(){return this.iterations_==null&&(this.iterations_=0),{name:"iter",tensor:Ee(this.iterations_,"int32")}}async getWeights(){throw new Error("getWeights() is not implemented for this optimizer yet.")}async setWeights(e){throw new Error(`setWeights() is not implemented for this optimizer class ${this.getClassName()}`)}async extractIterations(e){return this.iterations_=(await e[0].tensor.data())[0],e.slice(1)}}Object.defineProperty(Es,Symbol.hasInstance,{value:n=>n.minimize!=null&&n.computeGradients!=null&&n.applyGradients!=null});class rx extends Es{static get className(){return"Adadelta"}constructor(e,t,s=null){super(),this.learningRate=e,this.rho=t,this.epsilon=s,this.accumulatedGrads=[],this.accumulatedUpdates=[],s==null&&(this.epsilon=F.backend.epsilon())}applyGradients(e){(Array.isArray(e)?e.map(s=>s.name):Object.keys(e)).forEach((s,o)=>{const r=F.registeredVariables[s],i=!1;this.accumulatedGrads[o]==null&&(this.accumulatedGrads[o]={originalName:`${s}/accum_grad`,variable:V(()=>ke(r).variable(i))}),this.accumulatedUpdates[o]==null&&(this.accumulatedUpdates[o]={originalName:`${s}/accum_var`,variable:V(()=>ke(r).variable(i))});const a=Array.isArray(e)?e[o].tensor:e[s];if(a==null)return;const l=this.accumulatedGrads[o].variable,c=this.accumulatedUpdates[o].variable;V(()=>{const u=Q(A(l,this.rho),A(We(a),1-this.rho)),h=A(he(It(Q(c,this.epsilon)),It(Q(l,this.epsilon))),a),d=Q(A(c,this.rho),A(We(h),1-this.rho));l.assign(u),c.assign(d);const p=Q(A(h,-this.learningRate),r);r.assign(p)})}),this.incrementIterations()}dispose(){this.accumulatedUpdates!=null&&(ve(this.accumulatedGrads.map(e=>e.variable)),ve(this.accumulatedUpdates.map(e=>e.variable)))}async getWeights(){const e=[...this.accumulatedGrads,...this.accumulatedUpdates];return[await this.saveIterations()].concat(e.map(t=>({name:t.originalName,tensor:t.variable})))}async setWeights(e){e=await this.extractIterations(e);const t=e.length/2,s=!1;this.accumulatedGrads=e.slice(0,t).map(o=>({originalName:o.name,variable:o.tensor.variable(s)})),this.accumulatedUpdates=e.slice(t,t*2).map(o=>({originalName:o.name,variable:o.tensor.variable(s)}))}getConfig(){return{learningRate:this.learningRate,rho:this.rho,epsilon:this.epsilon}}static fromConfig(e,t){return new e(t.learningRate,t.rho,t.epsilon)}}class ix extends Es{static get className(){return"Adagrad"}constructor(e,t=.1){super(),this.learningRate=e,this.initialAccumulatorValue=t,this.accumulatedGrads=[]}applyGradients(e){(Array.isArray(e)?e.map(s=>s.name):Object.keys(e)).forEach((s,o)=>{const r=F.registeredVariables[s];this.accumulatedGrads[o]==null&&(this.accumulatedGrads[o]={originalName:`${s}/accumulator`,variable:V(()=>nc(r.shape,this.initialAccumulatorValue).variable(!1))});const i=Array.isArray(e)?e[o].tensor:e[s];if(i==null)return;const a=this.accumulatedGrads[o].variable;V(()=>{const l=Q(a,We(i));a.assign(l);const c=Q(A(he(i,It(Q(l,F.backend.epsilon()))),-this.learningRate),r);r.assign(c)})}),this.incrementIterations()}dispose(){this.accumulatedGrads!=null&&ve(this.accumulatedGrads.map(e=>e.variable))}async getWeights(){return[await this.saveIterations()].concat(this.accumulatedGrads.map(e=>({name:e.originalName,tensor:e.variable})))}async setWeights(e){e=await this.extractIterations(e);const t=!1;this.accumulatedGrads=e.map(s=>({originalName:s.name,variable:s.tensor.variable(t)}))}getConfig(){return{learningRate:this.learningRate,initialAccumulatorValue:this.initialAccumulatorValue}}static fromConfig(e,t){return new e(t.learningRate,t.initialAccumulatorValue)}}class ax extends Es{static get className(){return"Adam"}constructor(e,t,s,o=null){super(),this.learningRate=e,this.beta1=t,this.beta2=s,this.epsilon=o,this.accumulatedFirstMoment=[],this.accumulatedSecondMoment=[],V(()=>{this.accBeta1=Ee(t).variable(),this.accBeta2=Ee(s).variable()}),o==null&&(this.epsilon=F.backend.epsilon())}applyGradients(e){const t=Array.isArray(e)?e.map(s=>s.name):Object.keys(e);V(()=>{const s=fe(1,this.accBeta1),o=fe(1,this.accBeta2);t.forEach((r,i)=>{const a=F.registeredVariables[r],l=!1;this.accumulatedFirstMoment[i]==null&&(this.accumulatedFirstMoment[i]={originalName:`${r}/m`,variable:V(()=>ke(a).variable(l))}),this.accumulatedSecondMoment[i]==null&&(this.accumulatedSecondMoment[i]={originalName:`${r}/v`,variable:V(()=>ke(a).variable(l))});const c=Array.isArray(e)?e[i].tensor:e[r];if(c==null)return;const u=this.accumulatedFirstMoment[i].variable,h=this.accumulatedSecondMoment[i].variable,d=Q(A(u,this.beta1),A(c,1-this.beta1)),p=Q(A(h,this.beta2),A(We(c),1-this.beta2)),f=he(d,s),m=he(p,o);u.assign(d),h.assign(p);const g=Q(A(he(f,Q(It(m),this.epsilon)),-this.learningRate),a);a.assign(g)}),this.accBeta1.assign(A(this.accBeta1,this.beta1)),this.accBeta2.assign(A(this.accBeta2,this.beta2))}),this.incrementIterations()}dispose(){this.accBeta1.dispose(),this.accBeta2.dispose(),this.accumulatedFirstMoment!=null&&ve(this.accumulatedFirstMoment.map(e=>e.variable)),this.accumulatedSecondMoment!=null&&ve(this.accumulatedSecondMoment.map(e=>e.variable))}async getWeights(){const e=[...this.accumulatedFirstMoment,...this.accumulatedSecondMoment];return[await this.saveIterations()].concat(e.map(t=>({name:t.originalName,tensor:t.variable})))}async setWeights(e){e=await this.extractIterations(e),V(()=>{this.accBeta1.assign(eo(this.beta1,this.iterations_+1)),this.accBeta2.assign(eo(this.beta2,this.iterations_+1))});const t=e.length/2,s=!1;this.accumulatedFirstMoment=e.slice(0,t).map(o=>({originalName:o.name,variable:o.tensor.variable(s)})),this.accumulatedSecondMoment=e.slice(t,t*2).map(o=>({originalName:o.name,variable:o.tensor.variable(s)}))}getConfig(){return{learningRate:this.learningRate,beta1:this.beta1,beta2:this.beta2,epsilon:this.epsilon}}static fromConfig(e,t){return new e(t.learningRate,t.beta1,t.beta2,t.epsilon)}}class lx extends Es{static get className(){return"Adamax"}constructor(e,t,s,o=null,r=0){super(),this.learningRate=e,this.beta1=t,this.beta2=s,this.epsilon=o,this.decay=r,this.accumulatedFirstMoment=[],this.accumulatedWeightedInfNorm=[],V(()=>{this.iteration=Ee(0).variable(),this.accBeta1=Ee(t).variable()}),o==null&&(this.epsilon=F.backend.epsilon())}applyGradients(e){const t=Array.isArray(e)?e.map(s=>s.name):Object.keys(e);V(()=>{const s=fe(1,this.accBeta1),o=he(-this.learningRate,Q(A(this.iteration,this.decay),1));t.forEach((r,i)=>{const a=F.registeredVariables[r],l=!1;this.accumulatedFirstMoment[i]==null&&(this.accumulatedFirstMoment[i]={originalName:`${r}/m`,variable:ke(a).variable(l)}),this.accumulatedWeightedInfNorm[i]==null&&(this.accumulatedWeightedInfNorm[i]={originalName:`${r}/v`,variable:ke(a).variable(l)});const c=Array.isArray(e)?e[i].tensor:e[r];if(c==null)return;const u=this.accumulatedFirstMoment[i].variable,h=this.accumulatedWeightedInfNorm[i].variable,d=Q(A(u,this.beta1),A(c,1-this.beta1)),p=A(h,this.beta2),f=Tt(c),m=Ns(p,f);u.assign(d),h.assign(m);const g=Q(A(he(o,s),he(d,Q(m,this.epsilon))),a);a.assign(g)}),this.iteration.assign(Q(this.iteration,1)),this.accBeta1.assign(A(this.accBeta1,this.beta1))}),this.incrementIterations()}dispose(){this.accBeta1.dispose(),this.iteration.dispose(),this.accumulatedFirstMoment!=null&&ve(this.accumulatedFirstMoment.map(e=>e.variable)),this.accumulatedWeightedInfNorm!=null&&ve(this.accumulatedWeightedInfNorm.map(e=>e.variable))}async getWeights(){throw new Error("getWeights() is not implemented for Adamax yet.")}async setWeights(e){throw new Error("setWeights() is not implemented for Adamax yet.")}getConfig(){return{learningRate:this.learningRate,beta1:this.beta1,beta2:this.beta2,epsilon:this.epsilon,decay:this.decay}}static fromConfig(e,t){return new e(t.learningRate,t.beta1,t.beta2,t.epsilon,t.decay)}}class id extends Es{static get className(){return"SGD"}constructor(e){super(),this.learningRate=e,this.setLearningRate(e)}applyGradients(e){(Array.isArray(e)?e.map(s=>s.name):Object.keys(e)).forEach((s,o)=>{const r=Array.isArray(e)?e[o].tensor:e[s];if(r==null)return;const i=F.registeredVariables[s];V(()=>{const a=Q(A(this.c,r),i);i.assign(a)})}),this.incrementIterations()}setLearningRate(e){this.learningRate=e,this.c!=null&&this.c.dispose(),this.c=Fn(Ee(-e))}dispose(){this.c.dispose()}async getWeights(){return[await this.saveIterations()]}async setWeights(e){if(e=await this.extractIterations(e),e.length!==0)throw new Error("SGD optimizer does not have settable weights.")}getConfig(){return{learningRate:this.learningRate}}static fromConfig(e,t){return new e(t.learningRate)}}class cx extends id{static get className(){return"Momentum"}constructor(e,t,s=!1){super(e),this.learningRate=e,this.momentum=t,this.useNesterov=s,this.accumulations=[],this.m=Ee(this.momentum)}applyGradients(e){(Array.isArray(e)?e.map(s=>s.name):Object.keys(e)).forEach((s,o)=>{const r=F.registeredVariables[s];this.accumulations[o]==null&&(this.accumulations[o]={originalName:`${s}/momentum`,variable:V(()=>ke(r).variable(!1))});const i=this.accumulations[o].variable,a=Array.isArray(e)?e[o].tensor:e[s];a!=null&&V(()=>{let l;const c=Q(A(this.m,i),a);this.useNesterov?l=Q(A(this.c,Q(a,A(c,this.m))),r):l=Q(A(this.c,c),r),i.assign(c),r.assign(l)})}),this.incrementIterations()}dispose(){this.m.dispose(),this.accumulations!=null&&ve(this.accumulations.map(e=>e.variable))}setMomentum(e){this.momentum=e}async getWeights(){return[await this.saveIterations()].concat(this.accumulations.map(e=>({name:e.originalName,tensor:e.variable})))}async setWeights(e){e=await this.extractIterations(e);const t=!1;this.accumulations=e.map(s=>({originalName:s.name,variable:s.tensor.variable(t)}))}getConfig(){return{learningRate:this.learningRate,momentum:this.momentum,useNesterov:this.useNesterov}}static fromConfig(e,t){return new e(t.learningRate,t.momentum,t.useNesterov)}}class ux extends Es{static get className(){return"RMSProp"}constructor(e,t=.9,s=0,o=null,r=!1){if(super(),this.learningRate=e,this.decay=t,this.momentum=s,this.epsilon=o,this.accumulatedMeanSquares=[],this.accumulatedMoments=[],this.accumulatedMeanGrads=[],this.centered=r,o==null&&(this.epsilon=F.backend.epsilon()),e==null)throw new Error("learningRate for RMSPropOptimizer must be defined.")}applyGradients(e){(Array.isArray(e)?e.map(s=>s.name):Object.keys(e)).forEach((s,o)=>{const r=F.registeredVariables[s],i=!1;this.accumulatedMeanSquares[o]==null&&(this.accumulatedMeanSquares[o]={originalName:`${s}/rms`,variable:V(()=>ke(r).variable(i))}),this.accumulatedMoments[o]==null&&(this.accumulatedMoments[o]={originalName:`${s}/momentum`,variable:V(()=>ke(r).variable(i))}),this.accumulatedMeanGrads[o]==null&&this.centered&&(this.accumulatedMeanGrads[o]={originalName:`${s}/mg`,variable:V(()=>ke(r).variable(i))});const a=Array.isArray(e)?e[o].tensor:e[s];if(a==null)return;const l=this.accumulatedMeanSquares[o].variable,c=this.accumulatedMoments[o].variable;V(()=>{const u=Q(A(l,this.decay),A(We(a),1-this.decay));if(this.centered){const h=this.accumulatedMeanGrads[o].variable,d=Q(A(h,this.decay),A(a,1-this.decay)),p=he(A(a,this.learningRate),It(fe(u,Q(We(d),this.epsilon)))),f=Q(A(c,this.momentum),p);l.assign(u),h.assign(d),c.assign(f);const m=fe(r,f);r.assign(m)}else{const h=Q(A(l,this.decay),A(We(a),1-this.decay)),d=Q(A(c,this.momentum),he(A(a,this.learningRate),It(Q(h,this.epsilon))));l.assign(h),c.assign(d);const p=fe(r,d);r.assign(p)}})}),this.incrementIterations()}dispose(){this.accumulatedMeanSquares!=null&&ve(this.accumulatedMeanSquares.map(e=>e.variable)),this.accumulatedMeanGrads!=null&&this.centered&&ve(this.accumulatedMeanGrads.map(e=>e.variable)),this.accumulatedMoments!=null&&ve(this.accumulatedMoments.map(e=>e.variable))}async getWeights(){const e=[...this.accumulatedMeanSquares,...this.accumulatedMoments];return this.centered&&e.push(...this.accumulatedMeanGrads),[await this.saveIterations()].concat(e.map(t=>({name:t.originalName,tensor:t.variable})))}async setWeights(e){e=await this.extractIterations(e);const t=this.centered?e.length/3:e.length/2,s=!1;this.accumulatedMeanSquares=e.slice(0,t).map(o=>({originalName:o.name,variable:o.tensor.variable(s)})),this.accumulatedMoments=e.slice(t,t*2).map(o=>({originalName:o.name,variable:o.tensor.variable(s)})),this.centered&&(this.accumulatedMeanGrads=e.slice(t*2,t*3).map(o=>({originalName:o.name,variable:o.tensor.variable(s)})))}getConfig(){return{learningRate:this.learningRate,decay:this.decay,momentum:this.momentum,epsilon:this.epsilon,centered:this.centered}}static fromConfig(e,t){return new e(t.learningRate,t.decay,t.momentum,t.epsilon,t.centered)}}const qS=[rx,ix,ax,lx,cx,ux,id];function KS(){for(const n of qS)Y(n)}const XS="model",YS=".json",ZS=".weights.bin";function tf(n){return new Promise(e=>setTimeout(e)).then(n)}class so{constructor(e){if(!W().getBool("IS_BROWSER"))throw new Error("browserDownloads() cannot proceed because the current environment is not a browser.");e.startsWith(so.URL_SCHEME)&&(e=e.slice(so.URL_SCHEME.length)),(e==null||e.length===0)&&(e=XS),this.modelJsonFileName=e+YS,this.weightDataFileName=e+ZS}async save(e){if(typeof document>"u")throw new Error("Browser downloads are not supported in this environment since `document` is not present");const t=Is.join(e.weightData),s=window.URL.createObjectURL(new Blob([t],{type:"application/octet-stream"}));if(e.modelTopology instanceof ArrayBuffer)throw new Error("BrowserDownloads.save() does not support saving model topology in binary formats yet.");{const o=[{paths:["./"+this.weightDataFileName],weights:e.weightSpecs}],r=Cg(e,o),i=window.URL.createObjectURL(new Blob([JSON.stringify(r)],{type:"application/json"})),a=this.modelJsonAnchor==null?document.createElement("a"):this.modelJsonAnchor;if(a.download=this.modelJsonFileName,a.href=i,await tf(()=>a.dispatchEvent(new MouseEvent("click"))),e.weightData!=null){const l=this.weightDataAnchor==null?document.createElement("a"):this.weightDataAnchor;l.download=this.weightDataFileName,l.href=s,await tf(()=>l.dispatchEvent(new MouseEvent("click")))}return{modelArtifactsInfo:Ql(e)}}}}so.URL_SCHEME="downloads://";const JS=n=>W().getBool("IS_BROWSER")&&!Array.isArray(n)&&n.startsWith(so.URL_SCHEME)?QS(n.slice(so.URL_SCHEME.length)):null;dt.registerSaveRouter(JS);function QS(n="model"){return new so(n)}function nf(n,e,t,s){i(n),t=t??0,s=s??1,a(t,s);let o=0;const r=l=>(l.then(c=>{const u=t+ ++o/n.length*(s-t);return e(u),c}),l);function i(l){k(l!=null&&Array.isArray(l)&&l.length>0,()=>"promises must be a none empty array")}function a(l,c){k(l>=0&&l<=1,()=>`Progress fraction must be in range [0, 1], but got startFraction ${l}`),k(c>=0&&c<=1,()=>`Progress fraction must be in range [0, 1], but got endFraction ${c}`),k(c>=l,()=>`startFraction must be no more than endFraction, but got startFraction ${l} and endFraction ${c}`)}return Promise.all(n.map(r))}async function e2(n,e){e==null&&(e={});const t=e.fetchFunc==null?W().platform.fetch:e.fetchFunc,s=n.map(h=>t(h,e.requestInit,{isBinary:!0})),a=(e.onProgress==null?await Promise.all(s):await nf(s,e.onProgress,0,.5)).map(h=>h.arrayBuffer());return e.onProgress==null?await Promise.all(a):await nf(a,e.onProgress,.5,1)}function t2(n,e){var t;const s=e.fetchFunc==null?W().platform.fetch:e.fetchFunc;let o=0,r;return(t=e.onProgress)===null||t===void 0||t.call(e,0),new ReadableStream({pull:async i=>{for(var a;o<n.length;){r||(r=(await s(n[o],e.requestInit,{isBinary:!0})).body.getReader());const{done:l,value:c}=await r.read();if(l){o++,r=void 0,(a=e.onProgress)===null||a===void 0||a.call(e,o/n.length);continue}i.enqueue(c);return}i.close()}})}const n2="application/octet-stream",s2="application/json";class ad{constructor(e,t){if(this.DEFAULT_METHOD="POST",t==null&&(t={}),this.weightPathPrefix=t.weightPathPrefix,this.weightUrlConverter=t.weightUrlConverter,t.fetchFunc!=null?(k(typeof t.fetchFunc=="function",()=>"Must pass a function that matches the signature of `fetch` (see https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)"),this.fetch=t.fetchFunc):this.fetch=W().platform.fetch,k(e!=null&&e.length>0,()=>"URL path for http must not be null, undefined or empty."),Array.isArray(e)&&k(e.length===2,()=>`URL paths for http must have a length of 2, (actual length is ${e.length}).`),this.path=e,t.requestInit!=null&&t.requestInit.body!=null)throw new Error("requestInit is expected to have no pre-existing body, but has one.");this.requestInit=t.requestInit||{},this.loadOptions=t}async save(e){if(e.modelTopology instanceof ArrayBuffer)throw new Error("BrowserHTTPRequest.save() does not support saving model topology in binary formats yet.");const t=Object.assign({method:this.DEFAULT_METHOD},this.requestInit);t.body=new FormData;const s=[{paths:["./model.weights.bin"],weights:e.weightSpecs}],o=Cg(e,s);if(t.body.append("model.json",new Blob([JSON.stringify(o)],{type:s2}),"model.json"),e.weightData!=null){const i=Is.join(e.weightData);t.body.append("model.weights.bin",new Blob([i],{type:n2}),"model.weights.bin")}const r=await this.fetch(this.path,t);if(r.ok)return{modelArtifactsInfo:Ql(e),responses:[r]};throw new Error(`BrowserHTTPRequest.save() failed due to HTTP response status ${r.status}.`)}async loadModelJSON(){const e=await this.fetch(this.path,this.requestInit);if(!e.ok)throw new Error(`Request to ${this.path} failed with status code ${e.status}. Please verify this URL points to the model JSON of the model to load.`);let t;try{t=await e.json()}catch{let i=`Failed to parse model JSON of response from ${this.path}.`;throw this.path.endsWith(".pb")?i+=" Your path contains a .pb file extension. Support for .pb models have been removed in TensorFlow.js 1.0 in favor of .json models. You can re-convert your Python TensorFlow model using the TensorFlow.js 1.0 conversion scripts or you can convert your.pb models with the 'pb2json'NPM script in the tensorflow/tfjs-converter repository.":i+=" Please make sure the server is serving valid JSON for this request.",new Error(i)}const s=t.modelTopology,o=t.weightsManifest;if(s==null&&o==null)throw new Error(`The JSON from HTTP path ${this.path} contains neither model topology or manifest for weights.`);return t}async load(){if(this.loadOptions.streamWeights)return this.loadStream();const e=await this.loadModelJSON();return CC(e,t=>this.loadWeights(t))}async loadStream(){const e=await this.loadModelJSON(),t=await this.getWeightUrls(e.weightsManifest),s=Vp(e.weightsManifest),o=()=>t2(t,this.loadOptions);return Object.assign(Object.assign({},e),{weightSpecs:s,getWeightStream:o})}async getWeightUrls(e){const t=Array.isArray(this.path)?this.path[1]:this.path,[s,o]=o2(t),r=this.weightPathPrefix||s,i=[],a=[];for(const l of e)for(const c of l.paths)this.weightUrlConverter!=null?a.push(this.weightUrlConverter(c)):i.push(r+c+o);return this.weightUrlConverter&&i.push(...await Promise.all(a)),i}async loadWeights(e){const t=await this.getWeightUrls(e),s=Vp(e),o=await e2(t,this.loadOptions);return[s,o]}}ad.URL_SCHEME_REGEX=/^https?:\/\//;function o2(n){const e=n.lastIndexOf("/"),t=n.lastIndexOf("?"),s=n.substring(0,e),o=t>e?n.substring(t):"";return[s+"/",o]}function sf(n){return n.match(ad.URL_SCHEME_REGEX)!=null}const hx=(n,e)=>{if(typeof fetch>"u"&&(e==null||e.fetchFunc==null))return null;{let t=!0;if(Array.isArray(n)?t=n.every(s=>sf(s)):t=sf(n),t)return r2(n,e)}return null};dt.registerSaveRouter(hx);dt.registerLoadRouter(hx);function r2(n,e){return new ad(n,e)}function ld(n,e){const t=n.shape.length,s=e.shape.length;if(t<1)throw new Error(`tf.gatherND() expects the input to be rank 1 or higher, but the rank was ${t}.`);if(s<1)throw new Error(`tf.gatherND() expects the indices to be rank 1 or higher, but the rank was ${s}.`);if(e.dtype!=="int32")throw new Error(`tf.gatherND() expects the indices to be int32 type, but the dtype was ${e.dtype}.`);if(e.shape[s-1]>t)throw new Error(`index innermost dimension length must be <= tensor rank; saw: ${e.shape[s-1]} vs. ${t}`);if(q(n.shape)===0)throw new Error(`Requested more than 0 entries, but input is empty. Input shape: ${n.shape}.`);const o=e.shape,r=o[o.length-1];let i=1;for(let h=0;h<o.length-1;++h)i*=o[h];const a=n.shape,l=o.slice();l.pop();let c=1;for(let h=r;h<t;++h)c*=a[h],l.push(a[h]);const u=[...ce(n.shape).map(h=>h/c),1].slice(0,r);return[l,i,c,u]}const pu=-2,i2=-1;function dx(n,e,t){const s=n.shape.length;k(s===e.length,()=>`Error in slice${s}D: Length of begin ${e} must match the rank of the array (${s}).`),k(s===t.length,()=>`Error in slice${s}D: Length of size ${t} must match the rank of the array (${s}).`);for(let o=0;o<s;++o)k(e[o]+t[o]<=n.shape[o],()=>`Error in slice${s}D: begin[${o}] + size[${o}] (${e[o]+t[o]}) would overflow input.shape[${o}] (${n.shape[o]})`)}function px(n,e,t){const s=[];for(let o=0;o<n.length;o++)s[o]=Math.ceil((e[o]-n[o])/t[o]);return s}function fx(n,e,t){let s=t.length;for(let o=0;o<t.length;o++)if(t[o]>1){s=o;break}for(let o=s+1;o<t.length;o++)if(e[o]>0||t[o]!==n[o])return!1;return!0}function mx(n,e){let t=n.length>0?n[n.length-1]:1;for(let s=0;s<n.length-1;s++)t+=n[s]*e[s];return t}function cd(n,e,t){let s;const o=n.shape.length;typeof e=="number"?s=[e,...new Array(o-1).fill(0)]:e.length<o?s=e.concat(new Array(o-e.length).fill(0)):s=e.slice(),s.forEach(i=>{k(i!==-1,()=>"slice() does not support negative begin indexing.")});let r;return t==null?r=new Array(o).fill(-1):typeof t=="number"?r=[t,...new Array(o-1).fill(-1)]:t.length<o?r=t.concat(new Array(o-t.length).fill(-1)):r=t,r=r.map((i,a)=>i>=0?i:(k(i===-1,()=>`Negative size values should be exactly -1 but got ${i} for the slice() size at index ${a}.`),n.shape[a]-s[a])),[s,r]}function gx(n,e,t,s,o,r,i,a,l){let c;if(s==null?(c=new Array(e.length),c.fill(1)):c=s,i!=null&&(i&i-1)!==0)throw new Error("Multiple ellipses in slice is not allowed.");let u=!1;const h={dims:c.length,numAddAxisAfterEllipsis:0,begin:e.slice(),end:t.slice(),strides:c.slice(),beginMask:o,endMask:r,ellipsisMask:i,newAxisMask:a,shrinkAxisMask:l};for(let w=0;w<h.dims;w++)u&&(1<<w&a)!==0&&h.numAddAxisAfterEllipsis++,1<<w&i&&(u=!0);u||(h.ellipsisMask|=1<<h.dims,h.dims++);const d={dims:n.length,beginMask:0,endMask:0,beginValid:!1,endValid:!1};a2(h,d);let p=!0,f=!0,m=!0;const g=[],x=[];for(let w=0;w<n.length;++w){if(d.strides[w]===0)throw Error(`strides[${w}] must be non-zero`);const y=!!(d.shrinkAxisMask&1<<w),C=n[w];if(C===-1){g.push(y?1:-1);continue}const v=[d.beginMask&1<<w,d.endMask&1<<w],N=[d.strides[w]>0?0:-1,d.strides[w]>0?C:C-1];if(y&&d.strides[w]<=0)throw Error("only stride 1 allowed on non-range indexing.");m=m&&d.strides[w]===1;const T=!!(d.beginMask&1<<w&&d.endMask&1<<w);if(d.beginValid&&d.endValid){if(y){const R=d.begin[w]<0?C+d.begin[w]:d.begin[w];if(d.begin[w]=R,d.end[w]=d.begin[w]+1,R<0||R>=C)throw Error(`slice index ${d.begin[w]} of dimension ${w} out of bounds.`)}else d.begin[w]=of(d.begin[w],0,d.strides[w],C,v,N),d.end[w]=of(d.end[w],1,d.strides[w],C,v,N);const $=d.strides[w]===1&&d.begin[w]===0&&d.end[w]===C;p=p&&$,f=f&&(w===0&&d.strides[w]===1||$)}else p=p&&d.strides[w]===1&&T,f=f&&(w===0&&d.strides[w]===1||T);let S,I=!1;if(d.beginValid&&d.endValid?(S=d.end[w]-d.begin[w],I=!0):y?(S=1,I=!0):T&&C>=0&&(d.strides[w]<0?S=-C:S=C,I=!0),I){let $;S===0||S<0!=d.strides[w]<0?$=0:$=Math.trunc(S/d.strides[w])+(S%d.strides[w]!==0?1:0),g.push($)}else g.push(-1)}for(let w=0;w<d.finalShapeGatherIndices.length;++w){const y=d.finalShapeGatherIndices[w];y>=0?x.push(g[y]):y===pu&&x.push(1)}return{finalShapeSparse:x.filter((w,y)=>d.finalShapeGatherIndices[y]!==pu),finalShape:x,isIdentity:p,sliceDim0:f,isSimpleSlice:m,begin:d.begin,end:d.end,strides:d.strides}}function a2(n,e){e.beginMask=0,e.endMask=0,e.shrinkAxisMask=0;let t=0;e.beginValid=n.begin!=null,e.endValid=n.end!=null,e.begin=new Array(e.dims),e.end=new Array(e.dims),e.strides=new Array(e.dims),e.finalShapeGatherIndices=[],e.finalShapeGatherIndicesSparse=[],e.inputShapeGatherIndicesSparse=new Array(e.dims);for(let s=0;s<n.dims;s++)if(1<<s&n.ellipsisMask){const o=Math.min(e.dims-(n.dims-s)+1+n.numAddAxisAfterEllipsis,e.dims);for(;t<o;t++)e.begin[t]=0,e.end[t]=0,e.strides[t]=1,e.beginMask|=1<<t,e.endMask|=1<<t,e.finalShapeGatherIndices.push(t),e.finalShapeGatherIndicesSparse.push(-1),e.inputShapeGatherIndicesSparse[t]=s}else if(1<<s&n.newAxisMask)e.finalShapeGatherIndices.push(pu),e.finalShapeGatherIndicesSparse.push(-1);else{if(t===e.begin.length)throw Error(`Index out of range using input dim ${t}; input has only ${e.dims} dims, ${e.begin.length}.`);n.begin!=null&&(e.begin[t]=n.begin[s]),n.end!=null&&(e.end[t]=n.end[s]),e.strides[t]=n.strides[s],n.beginMask&1<<s&&(e.beginMask|=1<<t),n.endMask&1<<s&&(e.endMask|=1<<t),n.shrinkAxisMask&1<<s?(e.finalShapeGatherIndices.push(i2),e.finalShapeGatherIndicesSparse.push(-1),e.shrinkAxisMask|=1<<t):(e.finalShapeGatherIndices.push(t),e.finalShapeGatherIndicesSparse.push(s)),e.inputShapeGatherIndicesSparse[t]=s,t++}}function of(n,e,t,s,o,r){if(o[e])return t>0?r[e]:r[e+1&1];{const i=n<0?s+n:n;return i<r[0]?r[0]:i>r[1]?r[1]:i}}class l2{static sgd(e){return new id(e)}static momentum(e,t,s=!1){return new cx(e,t,s)}static rmsprop(e,t=.9,s=0,o=null,r=!1){return new ux(e,t,s,o,r)}static adam(e=.001,t=.9,s=.999,o=null){return new ax(e,t,s,o)}static adadelta(e=.001,t=.95,s=null){return new rx(e,t,s)}static adamax(e=.002,t=.9,s=.999,o=null,r=0){return new lx(e,t,s,o,r)}static adagrad(e,t=.1){return new ix(e,t)}}const as=l2;const c2=typeof requestAnimationFrame<"u"?requestAnimationFrame:typeof setImmediate<"u"?setImmediate:n=>n();function xx(){return new Promise(n=>c2(()=>n()))}function ud(n,e){const t=n[0].length;n.forEach((o,r)=>{k(o.length===t,()=>`Error in concat${t}D: rank of tensors[${r}] must be the same as the rank of the rest (${t})`)}),k(e>=0&&e<t,()=>`Error in concat${t}D: axis must be between 0 and ${t-1}.`);const s=n[0];n.forEach((o,r)=>{for(let i=0;i<t;i++)k(i===e||o[i]===s[i],()=>`Error in concat${t}D: Shape of tensors[${r}] (${o}) does not match the shape of the rest (${s}) along the non-concatenated axis ${r}.`)})}function On(n,e){const t=n[0].slice();for(let s=1;s<n.length;s++)t[e]+=n[s][e];return t}var gn;(function(n){n[n.FIRST_DIM_SIZE=0]="FIRST_DIM_SIZE",n[n.VALUE_ROWIDS=1]="VALUE_ROWIDS",n[n.ROW_LENGTHS=2]="ROW_LENGTHS",n[n.ROW_SPLITS=3]="ROW_SPLITS",n[n.ROW_LIMITS=4]="ROW_LIMITS",n[n.ROW_STARTS=5]="ROW_STARTS"})(gn||(gn={}));function bx(n,e,t){let s=new Array;if(t==null&&e==null)return s;if(e==null)for(;s.length<n+t.length;)s.push(-1);else s=e.slice();if(t==null)return s;if(n+t.length!==s.length)throw new Error(`rt input.shape and shape=${e} are incompatible: rt input.rank = ${n+t.length}, but shape.rank = ${s.length}`);for(let o=1;o<t.length;++o){const r=t[o],i=s[s.length-t.length+o],a=s[i];if(r>=0)if(a>=0){if(a!==r)throw new Error(`rt input.shape and shape=${e} are incompatible: rt input.shape[${o+n}] = ${r} but shape[${o+n}] = ${a}`)}else s[i]=r}return s}function yx(n){const e={FIRST_DIM_SIZE:gn.FIRST_DIM_SIZE,VALUE_ROWIDS:gn.VALUE_ROWIDS,ROW_LENGTHS:gn.ROW_LENGTHS,ROW_SPLITS:gn.ROW_SPLITS,ROW_LIMITS:gn.ROW_LIMITS,ROW_STARTS:gn.ROW_STARTS},t=[];for(const s of n)if(s in e)t.push(e[s]);else break;return t}function wx(n){return n.length===0?0:n[0]===gn.FIRST_DIM_SIZE?n.length-1:n.length}function Cx(n,e){if(n==null||e==null)return;const t=n.length,s=e.length;if(t>=s)throw new Error(`defaultValue.shape=${n} and ragged tensor flatValues.shape=${e}, are incompatible: defaultValue.rank = ${t} must be less than ragged tensor input flatValues.rank = ${s})`);for(let o=0;o<Math.min(t,s-1);++o){const r=n[o],i=e[o+1];if(r>=0&&i>=0&&r!==1&&r!==i)throw new Error(`defaultValue.shape=${n}, and ragged tensor input flatValues.shape=${e} are incompatible: defaultValue.shape[${o-n.length}] = ${r} but ragged tensor input.flatValues.shape[${o-n.length}] = ${i}`)}}const hd=30;function ic(n){return n<=hd?n:Zc(n,Math.floor(Math.sqrt(n)))}function dd(n,e,t){const s=t*(typeof n=="number"?n:n[0]),o=e*(typeof n=="number"?n:n[1]);return[s,o]}function Fi(n,e,t,s=!0){let o=[];if(s)o=o.concat(e.slice(0)),o.push(n[0]/t),o=o.concat(n.slice(1));else{o=o.concat(n[0]);const r=e.length;for(let i=0;i<r;++i)o=o.concat([n[i+1]/e[i],e[i]]);o=o.concat(n.slice(r+1))}return o}function Oi(n,e,t=!0){const s=[];if(t){s.push(e);for(let o=e+1;o<n;++o)o<=2*e?(s.push(o),s.push(o-(e+1))):s.push(o)}else{const o=[],r=[];for(let i=1;i<n;++i)i>=e*2+1||i%2===1?r.push(i):o.push(i);s.push(...o),s.push(0),s.push(...r)}return s}function _i(n,e,t,s=!0){const o=[];s?o.push(n[0]/t):o.push(n[0]*t);for(let r=1;r<n.length;++r)r<=e.length?s?o.push(e[r-1]*n[r]):o.push(n[r]/e[r-1]):o.push(n[r]);return o}function pd(n,e){const t=[0];for(let s=0;s<e;++s)t.push(n[s][0]);return t}function fd(n,e,t){const s=n.slice(0,1);for(let o=0;o<t;++o)s.push(n[o+1]-e[o][0]-e[o][1]);return s}const ac=1.7580993408473768,lc=1.0507009873554805;const md=.3275911,gd=.254829592,xd=-.284496736,bd=1.421413741,yd=-1.453152027,wd=1.061405429;function Zn(n,e){if(n.length!==e.length)throw new Error(`Cannot merge real and imag arrays of different lengths. real:${n.length}, imag: ${e.length}.`);const t=new Float32Array(n.length*2);for(let s=0;s<t.length;s+=2)t[s]=n[s/2],t[s+1]=e[s/2];return t}function $x(n){const e=new Float32Array(n.length/2),t=new Float32Array(n.length/2);for(let s=0;s<n.length;s+=2)e[s/2]=n[s],t[s/2]=n[s+1];return{real:e,imag:t}}function vx(n){const e=Math.ceil(n.length/4),t=new Float32Array(e),s=new Float32Array(e);for(let o=0;o<n.length;o+=4)t[Math.floor(o/4)]=n[o],s[Math.floor(o/4)]=n[o+1];return{real:t,imag:s}}function Ix(n){const e=Math.floor(n.length/4),t=new Float32Array(e),s=new Float32Array(e);for(let o=2;o<n.length;o+=4)t[Math.floor(o/4)]=n[o],s[Math.floor(o/4)]=n[o+1];return{real:t,imag:s}}function Cd(n,e){const t=n[e*2],s=n[e*2+1];return{real:t,imag:s}}function kx(n,e,t,s){n[s*2]=e,n[s*2+1]=t}function Sx(n,e){const t=new Float32Array(n/2),s=new Float32Array(n/2);for(let o=0;o<Math.ceil(n/2);o++){const r=(e?2:-2)*Math.PI*(o/n);t[o]=Math.cos(r),s[o]=Math.sin(r)}return{real:t,imag:s}}function Nx(n,e,t){const s=(t?2:-2)*Math.PI*(n/e),o=Math.cos(s),r=Math.sin(s);return{real:o,imag:r}}const Fc="->",u2=/->/g,rf=",",af="...";function $d(n,e){n=n.replace(/\s/g,"");const t=(n.length-n.replace(u2,"").length)/Fc.length;if(t<1)throw new Error("Equations without an arrow are not supported.");if(t>1)throw new Error(`Equation must contain exactly one arrow ("${Fc}").`);const[s,o]=n.split(Fc);k(s.indexOf(af)===-1,()=>`The ellipsis notation ("${af}") is not supported yet.`);const r=s.split(rf),i=r.length;if(e!==i)throw new Error(`Expected ${i} input tensors, received ${e}`);if(i>2)throw new Error("Support for more than 2 input tensors is not implemented yet.");const a=[];for(let d=0;d<o.length;++d){const p=o[d];if(!r.some(f=>f.indexOf(p)!==-1))throw new Error(`Output subscripts contain the label ${p} not present in the input subscripts.`);a.indexOf(p)===-1&&a.push(p)}for(let d=0;d<s.length;++d){const p=s[d];a.indexOf(p)===-1&&p!==rf&&a.push(p)}const l=new Array(r.length);for(let d=0;d<i;++d){if(new Set(r[d].split("")).size!==r[d].length)throw new Error(`Found duplicate axes in input component ${r[d]}. Support for duplicate axes in input is not implemented yet.`);l[d]=[];for(let p=0;p<r[d].length;++p)l[d].push(a.indexOf(r[d][p]))}const c=a.length,u=o.length,h=[];for(let d=u;d<c;++d)h.push(d);return{allDims:a,summedDims:h,idDims:l}}function vd(n,e){let t=new Array(n);t.fill(-1);for(let o=0;o<e.length;++o)t[e[o]]=o;const s=[];for(let o=0;o<n;++o)t[o]===-1&&s.push(o);return t=t.filter(o=>o!==-1),{permutationIndices:t,expandDims:s}}function Id(n,e,t){const s=new Array(n);for(let o=0;o<t.length;++o){const r=t[o].shape;for(let i=0;i<e[o].length;++i)s[e[o][i]]===void 0?s[e[o][i]]=r[i]:k(s[e[o][i]]===r[i],()=>`Expected dimension ${s[e[o][i]]} at axis ${i} of input shaped ${JSON.stringify(r)}, but got dimension ${r[i]}`)}}function kd(n,e){const t=n,s=[];let o=0;n.length===0&&t.push(-1),o=n.length+1;for(let i=0;i<o;++i)s.push([]);const r=[];for(let i=0;i<t.length;++i){const a=t[i],l=h2(e,a);for(const c of l)r.indexOf(c)===-1&&(s[i].push(c),r.push(c))}return{path:t,steps:s}}function Sd(n){return n.every((e,t)=>e===t)}function h2(n,e){const t=[];for(let s=0;s<n.length;++s)(n[s].length===0||n[s].indexOf(e)!==-1||e===-1)&&t.push(s);return t}function Nd(n,e,t=0){let s=[];if(typeof e=="number")k(n.shape[t]%e===0,()=>"Number of splits must evenly divide the axis."),s=new Array(e).fill(n.shape[t]/e);else{const o=e.reduce((i,a)=>(a===-1&&(i+=1),i),0);k(o<=1,()=>"There should be only one negative value in split array.");const r=e.indexOf(-1);if(r!==-1){const i=e.reduce((a,l)=>l>0?a+l:a);e[r]=n.shape[t]-i}k(n.shape[t]===e.reduce((i,a)=>i+a),()=>"The sum of sizes must match the size of the axis dimension."),s=e}return s}function Tx(n){return`Received SparseTensor with denseShape[0] = 0 but
  indices.shape[0] = ${n}`}function Ex(n,e){return`indices(${n}, 0) is invalid: ${e} < 0`}function Rx(n,e,t){return`indices(${n}, 0) is invalid: ${e} >= ${t}`}function Dx(n,e){return`only one output dimension may be -1, not both ${n} and ${e}`}function Ax(n,e){return`size ${n} must be non-negative, not ${e}`}function Fx(){return"reshape cannot infer the missing input size for an empty tensor unless all specified input sizes are non-zero"}function Ox(n,e){const t=q(n),s=q(e);return`Input to reshape is a SparseTensor with ${t}
  dense values, but the requested shape requires a multiple of ${s}. inputShape=${n} outputShape= ${e}`}function _x(n,e){const t=q(n),s=q(e);return`Input to reshape is a tensor with ${t} dense values, but the requested shape has ${s}. inputShape=${n} outputShape=${e}`}function fu(){return"segment ids must be >= 0"}function Lx(){return"segment ids are not increasing"}function Mx(n,e){return`Segment id ${n} out of range [0, ${e}), possibly because segmentIds input is not sorted.`}function Px(n,e,t){return`Bad: indices[${n}] == ${e} out of range [0, ${t})`}function d2(n,e){let t=!1,s;for(n<=hd?(s=n,t=!0):s=Zc(n,Math.floor(Math.sqrt(n)));!t;)s>e||s===n?t=!0:s=Zc(n,s+1);return s}function p2(n,e,t){const s=[],o=n.length;for(let r=0;r<o;r++)r!==e?s.push(n[r]):s.push(t);return s}function Bx(n,e,t,s){const o=e.shape.length,r=n.shape.length;if(s!==0&&(s<-o||s>o))throw new Error(`Expect batchDims in the range of [-${o}, ${o}], but got ${s}`);if(s<0&&(s+=o),s>r)throw new Error(`batchDims (${s}) must be less than rank(x) (
    ${r}).`);if(t<s)throw new Error(`batchDims (${s}) must be less than or equal to axis (${t}).`);for(let h=0;h<s;++h)if(n.shape[h]!==e.shape[h])throw new Error(`x.shape[${h}]: ${n.shape[h]} should be equal to indices.shape[${h}]: ${e.shape[h]}.`);const i=n.shape[t],a=[];let l=1,c=1,u=1;for(let h=0;h<s;++h)a.push(n.shape[h]),l*=n.shape[h];for(let h=s;h<t;h++)a.push(n.shape[h]),c*=n.shape[h];for(let h=s;h<o;h++)a.push(e.shape[h]);for(let h=t+1;h<r;h++)a.push(n.shape[h]),u*=n.shape[h];return{batchSize:l,sliceSize:u,outerSize:c,dimSize:i,outputShape:a}}function Jn(n){try{return n.map(e=>gs(e))}catch(e){throw new Error(`Failed to decode encoded string bytes into utf-8, error: ${e}`)}}function zx(n){return n.map(e=>ps(e))}const f2=Object.freeze(Object.defineProperty({__proto__:null,ERF_A1:gd,ERF_A2:xd,ERF_A3:bd,ERF_A4:yd,ERF_A5:wd,ERF_P:md,PARALLELIZE_THRESHOLD:hd,get RowPartitionType(){return gn},SELU_SCALE:lc,SELU_SCALEALPHA:ac,applyActivation:ed,assertAndGetBroadcastShape:ge,assertAxesAreInnerMostDims:wt,assertParamsConsistent:ud,assignToTypedArray:kx,axesAreInnerMostDims:Mh,calculateShapes:ho,checkEinsumDimSizes:Id,checkPadOnDimRoundingMode:zt,combineLocations:Lg,combineRaggedTensorToTensorShapes:bx,complexWithEvenIndex:vx,complexWithOddIndex:Ix,computeConv2DInfo:yt,computeConv3DInfo:ks,computeDefaultPad:Dh,computeDilation2DInfo:Ti,computeOptimalWindowSize:ic,computeOutAndReduceShapes:mt,computeOutShape:On,computePool2DInfo:cn,computePool3DInfo:es,convertConv2DDataFormat:ts,decodeEinsumEquation:$d,eitherStridesOrDilationsAreOne:kt,expandShapeToKeepDim:ot,exponent:Nx,exponents:Sx,fromStringArrayToUint8:zx,fromUint8ToStringArray:Jn,getAxesPermutation:Ke,getBroadcastDims:Ao,getComplexWithIndex:Cd,getEinsumComputePath:kd,getEinsumPermutation:vd,getFusedBiasGradient:Qh,getFusedDyActivation:Jh,getImageCenter:dd,getInnerMostAxes:Qe,getPermuted:Oi,getRaggedRank:wx,getReductionAxes:ut,getReshaped:Fi,getReshapedPermuted:_i,getRowPartitionTypesHelper:yx,getSliceBeginCoords:pd,getSliceSize:fd,getSparseFillEmptyRowsIndicesDenseShapeMismatch:Tx,getSparseFillEmptyRowsNegativeIndexErrorMessage:Ex,getSparseFillEmptyRowsOutOfRangeIndexErrorMessage:Rx,getSparseReshapeEmptyTensorZeroOutputDimErrorMessage:Fx,getSparseReshapeInputOutputMismatchErrorMessage:_x,getSparseReshapeInputOutputMultipleErrorMessage:Ox,getSparseReshapeMultipleNegativeOneOutputDimErrorMessage:Dx,getSparseReshapeNegativeOutputDimErrorMessage:Ax,getSparseSegmentReductionIndicesOutOfRangeErrorMessage:Px,getSparseSegmentReductionNegativeSegmentIdsErrorMessage:fu,getSparseSegmentReductionNonIncreasingSegmentIdsErrorMessage:Lx,getSparseSegmentReductionSegmentIdOutOfRangeErrorMessage:Mx,getUndoAxesPermutation:Ss,isIdentityPermutation:Sd,mergeRealAndImagArrays:Zn,prepareAndValidate:ld,prepareSplitSize:Nd,shouldFuse:td,splitRealAndImagArrays:$x,stridesOrDilationsArePositive:Js,tupleValuesAreOne:Zs,upcastType:Gt,validateDefaultValueShape:Cx,warn:Kt},Symbol.toStringTag,{value:"Module"}));KS();const Vx={kernelName:Ja,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(n,Ai(oe(t,"float32"),-1))}}};const m2={kernelName:Dr,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>{const s=We(oe(t,"float32")),o=It(fe(Ee(1),s));return Ze(he(n,o))}}}};const g2={kernelName:Ar,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>{const s=It(fe(We(oe(t,"float32")),1));return he(n,s)}}}};const x2={kernelName:Wo,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=ge(t.shape,s.shape);return{a:()=>{let a=n;const l=ut(t.shape,o);return l.length>0&&(a=ue(a,l)),_(a,t.shape)},b:()=>{let a=n;const l=ut(s.shape,o);return l.length>0&&(a=ue(a,l)),_(a,s.shape)}}}};const b2={kernelName:Wu,saveAllInputs:!0,gradFunc:(n,e)=>{const t={};return e.forEach((s,o)=>{t[o]=()=>n.clone()}),t}};const y2={kernelName:Qa,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>ke(t)}}};const w2={kernelName:el,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>ke(t)}}};const C2={kernelName:Fr,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,It(fe(Ee(1),We(oe(t,"float32")))))}}};const $2={kernelName:Or,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>{const s=It(Q(Ee(1),We(oe(t,"float32"))));return he(n,s)}}}};const v2={kernelName:Mr,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=ge(t.shape,s.shape);return{a:()=>{const a=Q(We(t),We(s));let l=A(n,he(s,a));const c=ut(t.shape,o);return c.length>0&&(l=ue(l,c)),_(l,t.shape)},b:()=>{const a=Q(We(t),We(s));let l=Ze(A(n,he(t,a)));const c=ut(s.shape,o);return c.length>0&&(l=ue(l,c)),_(l,s.shape)}}}};const I2={kernelName:_r,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,Q(We(oe(t,"float32")),1))}}};const k2={kernelName:Lr,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,fe(Ee(1),We(oe(t,"float32"))))}}};function S2(n,e,t,s,o,r){const i=E(n,"dy","avgPool3dGrad"),a=E(e,"input","avgPool3dGrad");let l=i,c=a,u=!1;a.rank===4&&(u=!0,l=_(i,[1,i.shape[0],i.shape[1],i.shape[2],i.shape[3]]),c=_(a,[1,a.shape[0],a.shape[1],a.shape[2],a.shape[3]])),k(l.rank===5,()=>`Error in avgPool3dGrad: dy must be rank 5 but got rank ${l.rank}.`),k(c.rank===5,()=>`Error in avgPool3dGrad: input must be rank 5 but got rank ${c.rank}.`),zt("avgPool3dGrad",o,r);const h={dy:l,input:c},d={filterSize:t,strides:s,pad:o,dimRoundingMode:r},p=F.runKernel(ju,h,d);return u?_(p,[p.shape[1],p.shape[2],p.shape[3],p.shape[4]]):p}const N2=L({avgPool3dGrad_:S2});const T2={kernelName:nl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{filterSize:o,strides:r,pad:i,dimRoundingMode:a}=t;return{x:()=>N2(n,s,o,r,i,a)}}};function E2(n,e,t,s,o){const r=E(n,"dy","avgPoolGrad"),i=E(e,"input","avgPoolGrad");k(i.rank===r.rank,()=>`Rank of input (${i.rank}) does not match rank of dy (${r.rank})`);let a=i,l=r,c=!1;i.rank===3&&(c=!0,a=_(i,[1,i.shape[0],i.shape[1],i.shape[2]]),l=_(r,[1,r.shape[0],r.shape[1],r.shape[2]])),k(l.rank===4,()=>`Error in avgPoolGrad: dy must be rank 4 but got rank ${l.rank}.`),k(a.rank===4,()=>`Error in avgPoolGrad: input must be rank 4 but got rank ${a.rank}.`);const u={dy:l,input:a},h={filterSize:t,strides:s,pad:o},d=F.runKernel(Hu,u,h);return c?_(d,[d.shape[1],d.shape[2],d.shape[3]]):d}const R2=L({avgPoolGrad_:E2});const D2={kernelName:tl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{filterSize:o,strides:r,pad:i}=t;return{x:()=>R2(n,s,o,r,i)}}};const A2={kernelName:sl,inputsToSave:["a","b"],gradFunc:(n,e,t)=>{const[s,o]=e,{transposeA:r,transposeB:i}=t;return!r&&!i?{a:()=>Te(n,o,!1,!0),b:()=>Te(s,n,!0,!1)}:!r&&i?{a:()=>Te(n,o,!1,!1),b:()=>Te(n,s,!0,!1)}:r&&!i?{a:()=>Te(o,n,!1,!0),b:()=>Te(s,n,!1,!1)}:{a:()=>Te(o,n,!0,!0),b:()=>Te(n,s,!0,!0)}}};const F2={kernelName:ol,gradFunc:(n,e,t)=>{const{blockShape:s,crops:o}=t;return{x:()=>Hh(n,s,o)}}};const O2={kernelName:Bw,gradFunc:(n,e,t)=>{const s=t,o=s.inputShape,r=s.shape,i=Array.from(r);for(let l=o.length-1;l>=0;l--)if(o[l]===r[l])i[l]=1;else if(o[l]!==1)throw new Error(`broadcastTo(): [${o}] cannot be broadcast to [${r}].`);const a=[];for(let l=0;l<i.length;l++)i[l]>1&&a.push(l);return{x:()=>ue(n,a,!0)}}};const _2={kernelName:Pr,gradFunc:n=>({x:()=>n.clone()})};const L2={kernelName:Br,gradFunc:n=>({x:()=>ke(n)})};const M2={kernelName:zr,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{clipValueMin:o,clipValueMax:r}=t;return{x:()=>Dt(Xn(co(s,o),Go(s,r)),n,ke(n))}}};const P2={kernelName:rl,inputsToSave:["x"],gradFunc:Vx.gradFunc};const B2={kernelName:il,saveAllInputs:!0,gradFunc:(n,e,t)=>{const s=e.map(l=>l.shape),{axis:o}=t,r=Ce(o,e[0].shape)[0],i=s.map(l=>l[r]);return Yt(n,i,r).map(l=>()=>l)}};const z2={kernelName:al,inputsToSave:["x","filter"],gradFunc:(n,e,t)=>{const[s,o]=e,{dilations:r,strides:i,pad:a,dataFormat:l}=t;return k(Zs(r),()=>`Error in gradient of conv2D: dilation rates greater than 1 are not yet supported in gradients. Got dilations '${r}'`),{x:()=>Oh(s.shape,n,o,i,a,l),filter:()=>Zh(s,n,o.shape,i,a,l)}}};const V2={kernelName:ll,inputsToSave:["dy","filter"],gradFunc:(n,e,t)=>{const[s,o]=e,{strides:r,pad:i,dataFormat:a,dimRoundingMode:l}=t;return{dy:()=>Qs(n,o,r,i,a,1,l),filter:()=>Zh(n,s,o.shape,r,i,a,l)}}};function W2(n,e,t,s,o){let r=n;n.rank===4&&(r=_(n,[1,n.shape[0],n.shape[1],n.shape[2],n.shape[3]]));let i=e;i.rank===4&&(i=_(e,[1,e.shape[0],e.shape[1],e.shape[2],e.shape[3]])),k(r.rank===5,()=>`Error in conv3dDerFilter: input must be rank 5, but got shape ${r.shape}.`),k(i.rank===5,()=>`Error in conv3dDerFilter: dy must be rank 5, but got shape ${i.shape}.`),k(t.length===5,()=>`Error in conv3dDerFilter: filterShape must be length 5, but got ${t}.`),k(r.shape[4]===t[3],()=>`Error in conv3dDerFilter: depth of input ${r.shape[4]}) must match input depth in filter (${t[3]}.`),k(i.shape[4]===t[4],()=>`Error in conv3dDerFilter: depth of dy (${i.shape[4]}) must match output depth for filter (${t[4]}).`);const a={x:r,dy:i},l={strides:s,pad:o,filterShape:t};return F.runKernel(Zu,a,l)}const U2=L({conv3DBackpropFilter_:W2});const G2={kernelName:cl,inputsToSave:["x","filter"],gradFunc:(n,e,t)=>{const{dilations:s,strides:o,pad:r}=t;k(Zs(s),()=>`Error in gradient of conv3D: dilation rates greater than 1 are not yet supported in gradients. Got dilations '${s}'`);const[i,a]=e;return{x:()=>Ag(i.shape,n,a,o,r),filter:()=>U2(i,n,a.shape,o,r)}}};const H2={kernelName:Vr,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(Ze(Yg(oe(t,"float32"))),n)}}};const j2={kernelName:Wr,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(Zg(oe(t,"float32")),n)}}};const q2={kernelName:ul,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{axis:o,exclusive:r,reverse:i}=t;return{x:()=>{const a=Ke([o],s.rank);let l=Og(n,o,r,!i);return a!=null&&(l=Ie(l,a)),l}}}};const K2={kernelName:hl,inputsToSave:["x","filter"],gradFunc:(n,e,t)=>{const{dilations:s,strides:o,pad:r,dimRoundingMode:i}=t,a=s??[1,1];k(Zs(a),()=>`Error in gradient of depthwiseConv2dNative: dilation rates greater than 1 are not yet supported. Got dilations '${a}'`);const[l,c]=e;return k(l.rank===4,()=>`Error in gradient of depthwiseConv2dNative: input must be rank 4, but got rank ${l.rank}.`),k(c.rank===4,()=>`Error in gradient of depthwiseConv2dNative: filter must be rank 4, but got rank ${c.rank}.`),k(l.shape[3]===c.shape[2],()=>`Error in gradient of depthwiseConv2d: number of input channels (${l.shape[3]}) must match the inChannels dimension in filter ${c.shape[2]}.`),k(kt(o,a),()=>`Error in gradient of depthwiseConv2d: Either strides or dilations must be  1. Got strides ${o} and dilations '${a}'.`),zt("depthwiseConv2d",r,i),{x:()=>tS(l.shape,n,c,o,r,a,i),filter:()=>Qk(l,n,c.shape,o,r,a,i)}}};const X2={kernelName:dl,inputsToSave:["x","filter"],gradFunc:(n,e,t)=>{const[s,o]=e,r={x:s,filter:o,dy:n},i={x:s,filter:o,dy:n};return{x:()=>F.runKernel(Jc,r,t),filter:()=>F.runKernel(Qc,i,t)}}};const Y2={kernelName:Gr,outputsToSave:[!0],gradFunc:(n,e)=>{const[t]=e,s={dy:n,y:t};return{x:()=>F.runKernel(ih,s)}}};const Z2={kernelName:Hr,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e,s=A(Pn(Ze(We(t))),2/Math.sqrt(Math.PI));return{x:()=>A(n,s)}}};const J2={kernelName:jr,outputsToSave:[!0],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(n,t)}}};const Q2={kernelName:fl,inputsToSave:["input"],gradFunc:(n,e)=>{const[t]=e;return{input:()=>_(n,t.shape)}}};const eN={kernelName:qr,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(n,Pn(t))}}};const tN={kernelName:Kr,gradFunc:n=>({x:()=>ke(n)})};const nN={kernelName:Xr,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=ge(t.shape,s.shape);return{a:()=>{const a=he(n,oe(s,"float32")),l=ut(t.shape,o);return l.length>0?_(ue(a,l),t.shape):a},b:()=>{let a=A(n,oe(t,"float32"));const l=ut(s.shape,o);l.length>0&&(a=_(ue(a,l),s.shape));const c=We(s);return Ze(he(a,oe(c,"float32")))}}}};const sN={kernelName:ml,inputsToSave:["x","mean","variance","scale"],gradFunc:(n,e,t)=>{const{varianceEpsilon:s}=t,[o,r,i,a]=e,l=a??Ee(1),c=ut(r.shape,o.shape),u=[];if(r.rank===1){for(let y=0;y<o.shape.length-1;++y)u.push(o.shape[y]);u.push(1)}const h=fe(o,r),d=A(n,l),p=qg(Q(i,Ee(s))),f=A(A(A(p,p),p),Ee(-.5));return{x:()=>r.rank===1?_(A(A(n,xn(_(p,[1,1,1,r.shape[0]]),u)),l),o.shape):_(A(A(n,p),l),o.shape),mean:()=>{let y=A(A(p,Ee(-1)),d);return r.rank===1&&(y=ue(y,c)),_(y,r.shape)},variance:()=>{let y=A(A(f,h),d);return r.rank===1&&(y=ue(y,c)),_(y,r.shape)},scale:()=>{const y=A(h,p);let C=A(n,y);return r.rank===1&&(C=ue(C,c)),_(C,r.shape)},offset:()=>{let y=n;return r.rank===1&&(y=ue(y,c)),_(y,r.shape)}}}};const oN={kernelName:gl,inputsToSave:["x","indices"],gradFunc:(n,e,t)=>{const[s,o]=e,{axis:r,batchDims:i}=t,a=Ce(r,s.shape)[0],l=(c,u,h)=>()=>{const d=c.shape,p=u.size,f=d.slice(0,a),m=f.length,g=d.slice(r,d.length).slice(1),x=g.length,b=lf(0,m),w=lf(m+1,m+1+x),y=cf([f,[p],g]),C=_(h,y),v=_(u,[p]),N=cf([[m],b,w]),T=Ie(C,N);let S=tx(T,v,c.shape[a]);const I=Ss(N);return S=Ie(S,I),S};if(i===1){const c=s.shape[0],u=s.split(c,0);return{x:()=>Yn(u.map((p,f)=>l(p,o.slice(f,1),n.slice(f,1))())).reshape(s.shape),indices:()=>o}}else return{x:l(s,o,n),indices:()=>o}}};function lf(n,e){const t=[];for(let s=n;s<e;++s)t.push(s);return t}function cf(n){const e=[];for(let t=0;t<n.length;++t)for(let s=0;s<n[t].length;++s)e.push(n[t][s]);return e}const rN={kernelName:Yr,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e;return{a:()=>ke(t),b:()=>ke(s)}}};const iN={kernelName:Zr,gradFunc:n=>({x:()=>oe(n,"float32")})};const aN={kernelName:Jr,gradFunc:n=>({x:()=>ke(n)})};const lN={kernelName:Qr,gradFunc:n=>({x:()=>ke(n)})};const cN={kernelName:ei,gradFunc:n=>({x:()=>ke(n)})};const uN={kernelName:bl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{alpha:o}=t,r=Jt(s,0);return{x:()=>Dt(r,n,A(n,o))}}};const hN={kernelName:ni,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,Q(t,1))}}};const dN={kernelName:ti,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,oe(t,"float32"))}}};const pN={kernelName:Vw,inputsToSave:[],outputsToSave:[!0],gradFunc:(n,e,t)=>{const[s]=e,{axis:o}=t;return{logits:()=>{const i=Pn(s);return fe(n,A(ue(n,o,!0),i))}}}};function fN(n,e,t,s=5,o=1,r=1,i=.5){const a={x:n,y:e,dy:t},l={depthRadius:s,bias:o,alpha:r,beta:i};return F.runKernel(dh,a,l)}const mN=L({localResponseNormalizationBackprop_:fN});const gN={kernelName:Il,inputsToSave:["x"],outputsToSave:[!0],gradFunc:(n,e,t)=>{const[s,o]=e,{depthRadius:r,bias:i,alpha:a,beta:l}=t;return{x:()=>mN(s,o,n,r,i,a,l)}}};function Wx(n,e,t,s){return e.rank<t.rank&&(e=_(e,ot(e.shape,s))),n.rank<t.rank&&(n=_(n,ot(n.shape,s))),{x:()=>A(n,oe(Mn(t,e),n.dtype))}}const uf={kernelName:kl,inputsToSave:["x"],outputsToSave:[!0],gradFunc:(n,e,t)=>{const s=t,{reductionIndices:o}=s,r=e[0],i=e[1],a=Ce(o,r.shape),l=Wx(n,i,r,a);return{x:()=>l.x()}}};const xN={kernelName:si,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e;return{a:()=>A(n,oe(co(t,s),"float32")),b:()=>A(n,oe(Ea(t,s),"float32"))}}};function bN(n,e,t,s,o,r,i){const a=E(n,"dy","maxPool3dGrad"),l=E(e,"input","maxPool3dGrad"),c=E(t,"output","maxPool3dGrad");let u=a,h=l,d=c,p=!1;l.rank===4&&(p=!0,u=_(a,[1,a.shape[0],a.shape[1],a.shape[2],a.shape[3]]),h=_(l,[1,l.shape[0],l.shape[1],l.shape[2],l.shape[3]]),d=_(c,[1,c.shape[0],c.shape[1],c.shape[2],c.shape[3]])),k(u.rank===5,()=>`Error in maxPool3dGrad: dy must be rank 5 but got rank ${u.rank}.`),k(h.rank===5,()=>`Error in maxPool3dGrad: input must be rank 5 but got rank ${h.rank}.`),k(d.rank===5,()=>`Error in maxPool3dGrad: output must be rank 5 but got rank ${d.rank}.`),zt("maxPool3dGrad",r,i);const f={dy:u,input:h,output:d},m={filterSize:s,strides:o,pad:r,dimRoundingMode:i},g=F.runKernel(fh,f,m);return p?_(g,[g.shape[1],g.shape[2],g.shape[3],g.shape[4]]):g}const yN=L({maxPool3dGrad_:bN});const wN={kernelName:Nl,inputsToSave:["x"],outputsToSave:[!0],gradFunc:(n,e,t)=>{const[s,o]=e,{filterSize:r,strides:i,pad:a,dimRoundingMode:l}=t;return{x:()=>yN(n,s,o,r,i,a,l)}}};function CN(n,e,t,s,o,r,i){const a=E(n,"dy","maxPoolGrad"),l=E(e,"input","maxPoolGrad"),c=E(t,"output","maxPoolGrad");k(l.rank===a.rank,()=>`Rank of input (${l.rank}) does not match rank of dy (${a.rank})`),k(a.rank===4,()=>`Error in maxPoolGrad: dy must be rank 4 but got rank ${a.rank}.`),k(l.rank===4,()=>`Error in maxPoolGrad: input must be rank 4 but got rank ${l.rank}.`),zt("maxPoolGrad",r,i);const u={dy:a,input:l,output:c},h={filterSize:s,strides:o,pad:r,dimRoundingMode:i};return F.runKernel(ph,u,h)}const $N=L({maxPoolGrad_:CN});const vN={kernelName:Sl,inputsToSave:["x"],outputsToSave:[!0],gradFunc:(n,e,t)=>{const[s,o]=e,{filterSize:r,strides:i,pad:a}=t;return{x:()=>$N(n,s,o,r,i,a)}}};const IN={kernelName:Tl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{axis:o}=t,r=Ce(o,s.shape),a=mt(s.shape,r)[1],l=q(a);return{x:()=>{const u=s.shape.slice();r.forEach(p=>{u[p]=1});const h=_(n,u);return he(A(h,Ts(s.shape,"float32")),l)}}}};const kN={kernelName:El,inputsToSave:["x"],outputsToSave:[!0],gradFunc:(n,e,t)=>{const s=t,{axis:o}=s,[r,i]=e,a=Ce(o,r.shape),l=Wx(n,i,r,a);return{x:()=>l.x()}}};const SN={kernelName:oi,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e;return{a:()=>A(n,oe(Go(t,s),"float32")),b:()=>A(n,oe(Jt(t,s),"float32"))}}};const NN={kernelName:Rl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const s=e[0],{paddings:o}=t,r=o.map(i=>i[0]);return{x:()=>ze(n,r,s.shape)}}};const TN={kernelName:ri,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=ge(t.shape,s.shape);return{a:()=>{const a=ut(t.shape,o);return a.length>0?_(ue(n,a),t.shape):n},b:()=>{const a=A(n,Ze(rc(he(t,s)))),l=ut(s.shape,o);return l.length>0?_(ue(a,l),s.shape):a}}}};const EN={kernelName:ii,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=ge(t.shape,s.shape);return{a:()=>{const a=A(n,oe(s,"float32")),l=ut(t.shape,o);return l.length>0?_(ue(a,l),t.shape):a},b:()=>{const a=A(n,oe(t,"float32")),l=ut(s.shape,o);return l.length>0?_(ue(a,l),s.shape):a}}}};const RN={kernelName:Dl,gradFunc:n=>({x:()=>Ze(n)})};const DN={kernelName:Ol,inputsToSave:["indices"],gradFunc:(n,e)=>{const t=e[0];return{indices:()=>st(t.shape,"float32")}}};const AN={kernelName:Fl,gradFunc:n=>({x:()=>ke(n)})};const FN={kernelName:_l,saveAllInputs:!0,gradFunc:(n,e,t)=>{const{axis:s}=t;return no(n,s).map(r=>()=>r)}};const hf={kernelName:Ll,inputsToSave:["x"],gradFunc:(n,e,t)=>{const s=e[0],{paddings:o}=t,r=o.map(i=>i[0]);return{x:()=>ze(n,r,s.shape)}}};const ON={kernelName:ai,inputsToSave:["a","b"],outputsToSave:[!0],gradFunc:(n,e)=>{const[t,s,o]=e,r=t,i=s,a=ge(r.shape,i.shape);return{a:()=>{const u=oe(i,"float32");let h=A(n,A(u,eo(r,fe(u,Ee(1)))));const d=ut(r.shape,a);return d.length>0&&(h=ue(h,d)),_(h,r.shape)},b:()=>{const u=Jt(r,0),h=Dt(u,Bn(r),ke(r));let d=A(n,A(o,h));const p=ut(i.shape,a);return p.length>0&&(d=ue(d,p)),_(d,i.shape)}}}};const _N={kernelName:Ml,inputsToSave:["x","alpha"],gradFunc:(n,e)=>{const[t,s]=e,o=Jt(t,0);return{x:()=>Dt(o,n,A(n,s)),alpha:()=>{let r=Dt(o,ke(n),A(n,t));const i=ut(s.shape,n.shape);return i.length>0&&(r=ue(r,i)),_(r,s.shape)}}}};function LN(n,e,t){const s=n.shape.slice();s[t]=1;const o=_(e,s),r=hu(n,t,!0,!1),i=hu(n,t,!0,!0),a=A(r,i);return A(o,a)}function MN(n,e,t){const s=n.shape.length,o=s-t.length,r=Ke(t,s);let i=n;r!=null&&(i=Ie(n,r));const a=i.shape.slice(),c=a.splice(s-t.length,t.length).reduce((d,p)=>d*p,1);a.push(c);const u=i.reshape(a);let h=LN(u,e,o);if(h=h.reshape(i.shape),r!=null){const d=Ss(r);h=Ie(h,d)}return h}const PN={kernelName:Pl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{axis:o}=t;let r=[];return o==null?r=s.shape.map((i,a)=>a):typeof o=="number"?r=[o]:r=o,{x:()=>MN(s,n,r)}}};const BN={kernelName:Ur,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=ge(t.shape,s.shape);return{a:()=>{const a=he(n,oe(s,"float32")),l=ut(t.shape,o);return l.length>0?_(ue(a,l),t.shape):a},b:()=>{let a=A(n,oe(t,"float32"));const l=ut(s.shape,o);l.length>0&&(a=_(ue(a,l),s.shape));const c=We(s);return Ze(he(a,oe(c,"float32")))}}}};const zN={kernelName:li,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,Ze(We(t)))}}};const VN={kernelName:ui,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e,s=A(Go(t,6),Ai(t));return{x:()=>A(n,oe(s,"float32"))}}};const WN={kernelName:ci,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(n,oe(Ai(t),"float32"))}}};const UN={kernelName:Bl,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>_(n,t.shape)}}};const GN={kernelName:Vl,inputsToSave:["images"],gradFunc:(n,e,t)=>{const[s]=e,o={dy:n,images:s};return{images:()=>F.runKernel(Ch,o,t)}}};const HN={kernelName:zl,inputsToSave:["images"],gradFunc:(n,e,t)=>{const[s]=e,o={dy:n,images:s};return{images:()=>F.runKernel(wh,o,t)}}};const jN={kernelName:Wl,gradFunc:(n,e,t)=>{const{dims:s}=t,o=Ce(s,n.shape);return{x:()=>to(n,o)}}};const qN={kernelName:hi,gradFunc:n=>({x:()=>ke(n)})};const KN={kernelName:di,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>Ze(he(n,A(eo(t,1.5),2)))}}};const XN={kernelName:Ul,inputsToSave:["condition"],gradFunc:(n,e)=>{const[t]=e;return{condition:()=>oe(ke(t),"float32"),t:()=>A(n,oe(t,n.dtype)),e:()=>A(n,oe(Vh(t),n.dtype))}}};const YN={kernelName:pi,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>{const s=Jt(t,Ee(0)),o=Ee(ac),r=Ee(lc),i=A(n,r),a=A(A(n,o),Pn(oe(t,"float32")));return Dt(s,i,a)}}}};const ZN={kernelName:xi,outputsToSave:[!0],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(n,A(t,fe(Ee(1),t)))}}};const JN={kernelName:gi,gradFunc:n=>({x:()=>ke(n)})};const QN={kernelName:fi,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(_h(oe(t,"float32")),n)}}};const eT={kernelName:mi,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(Fg(oe(t,"float32")),n)}}};const tT={kernelName:Gl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{begin:o,size:r}=t,i=s.shape,[a,l]=cd(s,o,r),c=[];for(let u=0;u<n.rank;u++)c.push([a[u],i[u]-a[u]-l[u]]);return{x:()=>Gh(n,c)}}};const nT={kernelName:Kl,outputsToSave:[!0],gradFunc:(n,e,t)=>{const[s]=e,{dim:o}=t,r=!0,i=A(n,s);return{logits:()=>fe(i,A(ue(i,[o],r),s))}}};const sT={kernelName:bi,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(n,Uo(t))}}};const df={kernelName:jl,gradFunc:(n,e,t)=>{const{blockShape:s,paddings:o}=t;return{x:()=>Fh(n,s,o)}}};const pf={kernelName:ql,gradFunc:(n,e,t)=>{const{axis:s}=t;return{x:()=>Mt(n,s)}}};const oT={kernelName:yi,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,A(It(oe(t,"float32")),2))}}};const rT={kernelName:$h,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(n,A(oe(t,"float32"),2))}}};const iT={kernelName:wi,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=Ee(2);return{a:()=>A(n,A(o,fe(t,s))),b:()=>A(n,A(o,fe(s,t)))}}};const aT={kernelName:ki,gradFunc:n=>({x:()=>ke(n)})};const lT={kernelName:Ci,inputsToSave:["a","b"],gradFunc:(n,e)=>{const[t,s]=e,o=ge(t.shape,s.shape);return{a:()=>{let a=n;const l=ut(t.shape,o);return l.length>0&&(a=ue(a,l)),_(a,t.shape)},b:()=>{let a=n;const l=ut(s.shape,o);return l.length>0&&(a=ue(a,l)),_(Ze(a),s.shape)}}}};const cT={kernelName:Hl,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,o=s.shape.slice(),{axis:r}=t;Ce(r,s.shape).forEach(c=>{o[c]=1});const a=_(n,o),l=A(a,Ts(s.shape,"float32"));return{x:()=>l}}};const uT={kernelName:$i,inputsToSave:["x"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>he(n,We(_h(t)))}}};const hT={kernelName:vi,outputsToSave:[!0],gradFunc:(n,e)=>{const[t]=e;return{x:()=>A(fe(Ee(1),We(t)),n)}}};const dT={kernelName:Ii,inputsToSave:["x"],gradFunc:(n,e,t)=>{const[s]=e,{reps:o}=t;return{x:()=>{let i=ke(s);if(s.rank===1)for(let a=0;a<o[0];++a)i=Q(i,ze(n,[a*s.shape[0]],[s.shape[0]]));else if(s.rank===2)for(let a=0;a<o[0];++a)for(let l=0;l<o[1];++l)i=Q(i,ze(n,[a*s.shape[0],l*s.shape[1]],[s.shape[0],s.shape[1]]));else if(s.rank===3)for(let a=0;a<o[0];++a)for(let l=0;l<o[1];++l)for(let c=0;c<o[2];++c)i=Q(i,ze(n,[a*s.shape[0],l*s.shape[1],c*s.shape[2]],[s.shape[0],s.shape[1],s.shape[2]]));else if(s.rank===4)for(let a=0;a<o[0];++a)for(let l=0;l<o[1];++l)for(let c=0;c<o[2];++c)for(let u=0;u<o[3];++u)i=Q(i,ze(n,[a*s.shape[0],l*s.shape[1],c*s.shape[2],u*s.shape[3]],[s.shape[0],s.shape[1],s.shape[2],s.shape[3]]));else throw new Error(`Gradient for tile operation is not implemented for rank-${s.rank} tensors yet.`);return i}}}};const pT={kernelName:ko,gradFunc:(n,e,t)=>{const s=t,{perm:o}=s,r=Ss(o);return{x:()=>Ie(n,r)}}};const fT={kernelName:Xl,gradFunc:(n,e,t)=>{const s=t,{axis:o}=s;return{value:()=>Yn(n,o)}}};const mT={kernelName:Yl,inputsToSave:["segmentIds"],gradFunc:(n,e)=>{const[t]=e;return{x:()=>gT(n,t)}}};function gT(n,e){const t=Ns(e,ke(e)),s=Ph(n,t);let o=co(e,Ee(0,"int32"));const r=s.rank-o.rank;for(let a=0;a<r;++a)o=_t(o,a+1);o=Xn(o,Ts(s.shape,"bool"));const i=ke(s);return Dt(o,s,i)}const xT={kernelName:Zl,gradFunc:n=>({x:()=>ke(n)})};const bT=[Vx,m2,g2,x2,b2,y2,w2,C2,$2,v2,I2,k2,T2,D2,A2,F2,O2,_2,L2,M2,P2,B2,V2,z2,G2,H2,j2,q2,K2,X2,BN,Y2,Z2,J2,Q2,eN,nN,tN,sN,oN,rN,iN,aN,lN,cN,uN,hN,dN,pN,gN,uf,uf,xN,wN,vN,IN,kN,SN,NN,TN,EN,RN,DN,AN,FN,hf,hf,ON,_N,PN,zN,VN,WN,UN,GN,HN,jN,qN,KN,XN,YN,ZN,JN,QN,eT,tT,nT,sT,df,df,pf,pf,oT,iT,rT,aT,lT,cT,uT,hT,dT,pT,fT,mT,xT];for(const n of bT)Uw(n);G().prototype.abs=function(){return this.throwIfDisposed(),Tt(this)};G().prototype.acos=function(){return this.throwIfDisposed(),qC(this)};G().prototype.acosh=function(){return this.throwIfDisposed(),XC(this)};G().prototype.add=function(n){return this.throwIfDisposed(),Q(this,n)};G().prototype.all=function(n,e){return this.throwIfDisposed(),Eg(this,n,e)};G().prototype.any=function(n,e){return this.throwIfDisposed(),cu(this,n,e)};G().prototype.argMax=function(n){return this.throwIfDisposed(),xr(this,n)};G().prototype.argMin=function(n){return this.throwIfDisposed(),e$(this,n)};G().prototype.asScalar=function(){return this.throwIfDisposed(),k(this.size===1,()=>"The array must have only 1 element."),_(this,[])};G().prototype.asType=function(n){return this.throwIfDisposed(),oe(this,n)};G().prototype.as1D=function(){return this.throwIfDisposed(),_(this,[this.size])};G().prototype.as2D=function(n,e){return this.throwIfDisposed(),_(this,[n,e])};G().prototype.as3D=function(n,e,t){return this.throwIfDisposed(),_(this,[n,e,t])};G().prototype.as4D=function(n,e,t,s){return this.throwIfDisposed(),_(this,[n,e,t,s])};G().prototype.as5D=function(n,e,t,s,o){return this.throwIfDisposed(),_(this,[n,e,t,s,o])};G().prototype.asin=function(){return this.throwIfDisposed(),n$(this)};G().prototype.asinh=function(){return this.throwIfDisposed(),o$(this)};G().prototype.atan=function(){return this.throwIfDisposed(),i$(this)};G().prototype.atan2=function(n){return this.throwIfDisposed(),l$(this,n)};G().prototype.atanh=function(){return this.throwIfDisposed(),u$(this)};G().prototype.avgPool=function(n,e,t,s){return this.throwIfDisposed(),Ah(this,n,e,t,s)};G().prototype.batchToSpaceND=function(n,e){return this.throwIfDisposed(),Fh(this,n,e)};G().prototype.batchNorm=function(n,e,t,s,o){return this.throwIfDisposed(),tc(this,n,e,t,s,o)};G().prototype.broadcastTo=function(n){return this.throwIfDisposed(),pr(this,n)};G().prototype.cast=function(n){return this.throwIfDisposed(),oe(this,n)};G().prototype.ceil=function(){return this.throwIfDisposed(),M$(this)};G().prototype.clipByValue=function(n,e){return this.throwIfDisposed(),Zt(this,n,e)};G().prototype.concat=function(n,e){return this.throwIfDisposed(),n instanceof rt&&(n=[n]),Mt([this,...n],e)};G().prototype.conv1d=function(n,e,t,s,o,r){return this.throwIfDisposed(),Rg(this,n,e,t,s,o,r)};G().prototype.conv2dTranspose=function(n,e,t,s,o){return this.throwIfDisposed(),Dg(this,n,e,t,s,o)};G().prototype.conv2d=function(n,e,t,s,o,r){return this.throwIfDisposed(),Qs(this,n,e,t,s,o,r)};G().prototype.cos=function(){return this.throwIfDisposed(),_h(this)};G().prototype.cosh=function(){return this.throwIfDisposed(),Fg(this)};G().prototype.cumprod=function(n,e,t){return this.throwIfDisposed(),hu(this,n,e,t)};G().prototype.cumsum=function(n,e,t){return this.throwIfDisposed(),Og(this,n,e,t)};G().prototype.depthToSpace=function(n,e){return this.throwIfDisposed(),lv(this,n,e)};G().prototype.depthwiseConv2d=function(n,e,t,s,o,r){return this.throwIfDisposed(),Lh(this,n,e,t,s,o,r)};G().prototype.dilation2d=function(n,e,t,s,o){return this.throwIfDisposed(),hv(this,n,e,t,s,o)};G().prototype.divNoNan=function(n){return this.throwIfDisposed(),gv(this,n)};G().prototype.div=function(n){return this.throwIfDisposed(),he(this,n)};G().prototype.dot=function(n){return this.throwIfDisposed(),bv(this,n)};G().prototype.elu=function(){return this.throwIfDisposed(),sc(this)};G().prototype.equal=function(n){return this.throwIfDisposed(),Mn(this,n)};G().prototype.erf=function(){return this.throwIfDisposed(),_g(this)};G().prototype.euclideanNorm=function(n,e){return this.throwIfDisposed(),Rv(this,n,e)};G().prototype.exp=function(){return this.throwIfDisposed(),Pn(this)};G().prototype.expandDims=function(n){return this.throwIfDisposed(),_t(this,n)};G().prototype.expm1=function(){return this.throwIfDisposed(),Ov(this)};G().prototype.fft=function(){return this.throwIfDisposed(),Qg(this)};G().prototype.flatten=function(){return this.throwIfDisposed(),_(this,[this.size])};G().prototype.floor=function(){return this.throwIfDisposed(),rc(this)};G().prototype.floorDiv=function(n){return this.throwIfDisposed(),Tg(this,n)};G().prototype.gather=function(n,e,t){return this.throwIfDisposed(),Ph(this,n,e,t)};G().prototype.greaterEqual=function(n){return this.throwIfDisposed(),co(this,n)};G().prototype.greater=function(n){return this.throwIfDisposed(),Jt(this,n)};G().prototype.ifft=function(){return this.throwIfDisposed(),du(this)};G().prototype.irfft=function(){return this.throwIfDisposed(),Ik(this)};G().prototype.isFinite=function(){return this.throwIfDisposed(),Uv(this)};G().prototype.isInf=function(){return this.throwIfDisposed(),Hv(this)};G().prototype.isNaN=function(){return this.throwIfDisposed(),qv(this)};G().prototype.leakyRelu=function(n){return this.throwIfDisposed(),zh(this,n)};G().prototype.lessEqual=function(n){return this.throwIfDisposed(),Go(this,n)};G().prototype.less=function(n){return this.throwIfDisposed(),Ea(this,n)};G().prototype.localResponseNormalization=function(n,e,t,s){return this.throwIfDisposed(),Jv(this,n,e,t,s)};G().prototype.logSigmoid=function(){return this.throwIfDisposed(),rI(this)};G().prototype.logSoftmax=function(n){return this.throwIfDisposed(),zg(this,n)};G().prototype.logSumExp=function(n,e){return this.throwIfDisposed(),Vg(this,n,e)};G().prototype.log=function(){return this.throwIfDisposed(),Bn(this)};G().prototype.log1p=function(){return this.throwIfDisposed(),Bg(this)};G().prototype.logicalAnd=function(n){return this.throwIfDisposed(),Xn(this,n)};G().prototype.logicalNot=function(){return this.throwIfDisposed(),Vh(this)};G().prototype.logicalOr=function(n){return this.throwIfDisposed(),Wg(this,n)};G().prototype.logicalXor=function(n){return this.throwIfDisposed(),pI(this,n)};G().prototype.matMul=function(n,e,t){return this.throwIfDisposed(),Te(this,n,e,t)};G().prototype.maxPool=function(n,e,t,s){return this.throwIfDisposed(),Wh(this,n,e,t,s)};G().prototype.max=function(n,e){return this.throwIfDisposed(),yn(this,n,e)};G().prototype.maximum=function(n){return this.throwIfDisposed(),Ns(this,n)};G().prototype.mean=function(n,e){return this.throwIfDisposed(),nt(this,n,e)};G().prototype.min=function(n,e){return this.throwIfDisposed(),Ta(this,n,e)};G().prototype.minimum=function(n){return this.throwIfDisposed(),wr(this,n)};G().prototype.mirrorPad=function(n,e){return this.throwIfDisposed(),CI(this,n,e)};G().prototype.mod=function(n){return this.throwIfDisposed(),vI(this,n)};G().prototype.mul=function(n){return this.throwIfDisposed(),A(this,n)};G().prototype.neg=function(){return this.throwIfDisposed(),Ze(this)};G().prototype.norm=function(n,e,t){return this.throwIfDisposed(),oc(this,n,e,t)};G().prototype.notEqual=function(n){return this.throwIfDisposed(),Ra(this,n)};G().prototype.oneHot=function(n,e=1,t=0){return this.throwIfDisposed(),Ug(this,n,e,t)};G().prototype.onesLike=function(){return this.throwIfDisposed(),ln(this)};G().prototype.pad=function(n,e){return this.throwIfDisposed(),Gh(this,n,e)};G().prototype.pool=function(n,e,t,s,o,r){return this.throwIfDisposed(),FI(this,n,e,t,s,o,r)};G().prototype.pow=function(n){return this.throwIfDisposed(),eo(this,n)};G().prototype.prelu=function(n){return this.throwIfDisposed(),jh(this,n)};G().prototype.prod=function(n,e){return this.throwIfDisposed(),LI(this,n,e)};G().prototype.reciprocal=function(){return this.throwIfDisposed(),ok(this)};G().prototype.relu=function(){return this.throwIfDisposed(),uo(this)};G().prototype.relu6=function(){return this.throwIfDisposed(),Hg(this)};G().prototype.reshapeAs=function(n){return this.throwIfDisposed(),_(this,n.shape)};G().prototype.reshape=function(n){return this.throwIfDisposed(),_(this,n)};G().prototype.resizeBilinear=function(n,e,t){return this.throwIfDisposed(),sx(this,n,e,t)};G().prototype.resizeNearestNeighbor=function(n,e,t){return this.throwIfDisposed(),ox(this,n,e,t)};G().prototype.reverse=function(n){return this.throwIfDisposed(),to(this,n)};G().prototype.rfft=function(){return this.throwIfDisposed(),Nk(this)};G().prototype.round=function(){return this.throwIfDisposed(),jg(this)};G().prototype.rsqrt=function(){return this.throwIfDisposed(),qg(this)};G().prototype.selu=function(){return this.throwIfDisposed(),Kg(this)};G().prototype.separableConv2d=function(n,e,t,s,o,r){return this.throwIfDisposed(),Xg(this,n,e,t,s,o,r)};G().prototype.sigmoid=function(){return this.throwIfDisposed(),Uo(this)};G().prototype.sign=function(){return this.throwIfDisposed(),pk(this)};G().prototype.sin=function(){return this.throwIfDisposed(),Yg(this)};G().prototype.sinh=function(){return this.throwIfDisposed(),Zg(this)};G().prototype.slice=function(n,e){return this.throwIfDisposed(),ze(this,n,e)};G().prototype.softmax=function(n){return this.throwIfDisposed(),Yh(this,n)};G().prototype.softplus=function(){return this.throwIfDisposed(),Ei(this)};G().prototype.spaceToBatchND=function(n,e){return this.throwIfDisposed(),Hh(this,n,e)};G().prototype.split=function(n,e){return this.throwIfDisposed(),Yt(this,n,e)};G().prototype.sqrt=function(){return this.throwIfDisposed(),It(this)};G().prototype.square=function(){return this.throwIfDisposed(),We(this)};G().prototype.squaredDifference=function(n){return this.throwIfDisposed(),Ek(this,n)};G().prototype.squeeze=function(n){return this.throwIfDisposed(),Di(this,n)};G().prototype.stack=function(n,e){this.throwIfDisposed();const t=n instanceof rt?[this,n]:[this,...n];return Yn(t,e)};G().prototype.step=function(n){return this.throwIfDisposed(),Ai(this,n)};G().prototype.stridedSlice=function(n,e,t,s,o,r,i,a){return this.throwIfDisposed(),Ok(this,n,e,t,s,o,r,i,a)};G().prototype.sub=function(n){return this.throwIfDisposed(),fe(this,n)};G().prototype.sum=function(n,e){return this.throwIfDisposed(),ue(this,n,e)};G().prototype.tan=function(){return this.throwIfDisposed(),Lk(this)};G().prototype.tanh=function(){return this.throwIfDisposed(),ec(this)};G().prototype.tile=function(n){return this.throwIfDisposed(),xn(this,n)};G().prototype.toBool=function(){return this.throwIfDisposed(),oe(this,"bool")};G().prototype.toFloat=function(){return this.throwIfDisposed(),oe(this,"float32")};G().prototype.toInt=function(){return this.throwIfDisposed(),oe(this,"int32")};G().prototype.topk=function(n,e){return this.throwIfDisposed(),Pk(this,n,e)};G().prototype.transpose=function(n){return this.throwIfDisposed(),Ie(this,n)};G().prototype.unique=function(n){return this.throwIfDisposed(),Vk(this,n)};G().prototype.unsortedSegmentSum=function(n,e){return this.throwIfDisposed(),tx(this,n,e)};G().prototype.unstack=function(n){return this.throwIfDisposed(),no(this,n)};G().prototype.where=function(n,e){return this.throwIfDisposed(),Dt(n,this,e)};G().prototype.zerosLike=function(){return this.throwIfDisposed(),ke(this)};class Nn extends Error{constructor(e){super(e),Object.setPrototypeOf(this,Nn.prototype)}}class on extends Error{constructor(e){super(e),Object.setPrototypeOf(this,on.prototype)}}class D extends Error{constructor(e){super(e),Object.setPrototypeOf(this,D.prototype)}}class be extends Error{constructor(e){super(e),Object.setPrototypeOf(this,be.prototype)}}class Td extends Error{constructor(e){super(e),Object.setPrototypeOf(this,Td.prototype)}}class Ux{constructor(e){this.maxEntries=e||100,this.cache=new Map}get(e){let t;return this.cache.has(e)&&(t=this.cache.get(e),this.cache.delete(e),this.cache.set(e,t)),t}put(e,t){if(this.cache.has(e))this.cache.delete(e);else if(this.cache.size>=this.maxEntries){const s=this.cache.keys().next().value;this.cache.delete(s)}this.cache.set(e,t)}getMaxEntries(){return this.maxEntries}setMaxEntries(e){if(e<0)throw new Error(`The maxEntries of LRU caches must be at least 0, but got ${e}.`);if(this.maxEntries>e)for(let t=0;t<this.maxEntries-e;t++){const s=this.cache.keys().next().value;this.cache.delete(s)}this.maxEntries=e}}function oo(n,e){if(Array.isArray(n)){let t=[];for(let s=0;s<e;s++)t=t.concat(n);return t}else{const t=new Array(e);return t.fill(n),t}}function Tn(n,e){if(!n)throw new Td(e)}function ff(n,e){let t=0;for(const s of n)s===e&&t++;return t}function Lt(n){return n.length===1?n[0]:n}function Ae(n){return Array.isArray(n)?n:[n]}function Hn(n){const t=n.replace(/(.)([A-Z][a-z0-9]+)/g,"$1_$2").replace(/([a-z])([A-Z])/g,"$1_$2").toLowerCase();return t[0]!=="_"?t:"private"+t}function Bs(n){return n.length<=1||n.indexOf("_")===-1?n:n.replace(/[_]+(\w|$)/g,(e,t)=>t.toUpperCase())}let en={};function Ed(n){if(n==null)return null;const e={};return e.className=n.getClassName(),e.config=n.getConfig(),e}function mu(n){if(!(n==null||typeof n!="object"))if(Array.isArray(n))n.forEach(e=>mu(e));else{const e=Object.keys(n);for(const t of e){const s=n[t];s!=null&&typeof s=="object"&&(!Array.isArray(s)&&s.type==="ndarray"&&typeof s.value=="number"?n[t]=s.value:mu(s))}}}function Li(n,e={},t={},s="object",o=!1){if(typeof n=="string"){const r=n;let i;if(r in t)i=t[r];else if(r in en)i=en[r];else if(i=e[r],i==null)throw new D(`Unknown ${s}: ${n}. This may be due to one of the following reasons:
1. The ${s} is defined in Python, in which case it needs to be ported to TensorFlow.js or your JavaScript code.
2. The custom ${s} is defined in JavaScript, but is not registered properly with tf.serialization.registerClass().`);return i}else{const r=n;if(r.className==null||r.config==null)throw new D(`${s}: Improper config format: ${JSON.stringify(r)}.
'className' and 'config' must set.`);const i=r.className;let a,l;if(i in t?[a,l]=t[i]:i in en?[a,l]=en.className:i in e&&([a,l]=e[i]),a==null)throw new D(`Unknown ${s}: ${i}. This may be due to one of the following reasons:
1. The ${s} is defined in Python, in which case it needs to be ported to TensorFlow.js or your JavaScript code.
2. The custom ${s} is defined in JavaScript, but is not registered properly with tf.serialization.registerClass().`);if(l!=null){const c={};for(const p of Object.keys(en))c[p]=en[p];for(const p of Object.keys(t))c[p]=t[p];const u=r.config;u.customObjects=c;const h=Object.assign({},en);for(const p of Object.keys(t))en[p]=t[p];mu(r.config);const d=l(a,r.config,t,o);return en=Object.assign({},h),d}else{const c=Object.assign({},en);for(const h of Object.keys(t))en[h]=t[h];const u=new a(r.config);return en=Object.assign({},c),u}}}function yT(n,e){return n<e?-1:n>e?1:0}function Qi(n,e){return-1*yT(n,e)}function fs(n){if(n==null)return n;const e=[];for(const t of n)e.indexOf(t)===-1&&e.push(t);return e}function wT(n){if(n==null)throw new D(`Invalid value in obj: ${JSON.stringify(n)}`);for(const e in n)if(n.hasOwnProperty(e))return!1;return!0}function po(n,e,t){if(t!=null&&n.indexOf(t)<0)throw new D(`${t} is not a valid ${e}.  Valid values are ${n} or null/undefined.`)}function Rd(n,e,t=0,s=1/0){return Tn(t>=0),Tn(s>=t),Array.isArray(n)&&n.length>=t&&n.length<=s&&n.every(o=>typeof o===e)}function ft(n,e){Array.isArray(n)?(k(n.length>0,()=>`${e} is unexpectedly an empty array.`),n.forEach((t,s)=>ft(t,`element ${s+1} of ${e}`))):k(Number.isInteger(n)&&n>0,()=>`Expected ${e} to be a positive integer, but got ${Gx(n)}.`)}function Gx(n){return n===null?"null":Array.isArray(n)?"["+n.map(e=>Gx(e)).join(",")+"]":typeof n=="string"?`"${n}"`:`${n}`}function CT(n,e,t){let s=t!=null?t():Ot(),o;return(...i)=>{const a=t!=null?t():Ot();return a-s<e||(s=a,o=n(...i)),o}}function Hx(n){return n==="relu"?"relu":n==="linear"?"linear":n==="elu"?"elu":null}let $T=0;function jx(){return $T++}const ea={};function cc(n=""){return n in ea||(ea[n]=0),ea[n]+=1,n+ea[n].toString()}const vT=["channelsFirst","channelsLast"],IT=["nearest","bilinear"],kT=["valid","same","causal"],ST=["max","avg"],NT=["sum","mul","concat","ave"];const yo=new Map;function et(n){po(vT,"DataFormat",n)}function TT(n){po(IT,"InterpolationFormat",n)}function Qt(n){po(kT,"PaddingMode",n)}function qx(n){po(ST,"PoolMode",n)}const mr=[],mf="/";function Hs(n,e){mr.push(n);try{const t=e();return mr.pop(),t}catch(t){throw mr.pop(),t}}function ET(){return mr.length===0?"":mr.join(mf)+mf}function Kx(n){if(!Yx(n))throw new Error("Not a valid tensor name: '"+n+"'");return ET()+n}function Xx(n){if(!Yx(n))throw new Error("Not a valid tensor name: '"+n+"'");yo.has(n)||yo.set(n,0);const e=yo.get(n);if(yo.set(n,yo.get(n)+1),e>0){const t=`${n}_${e}`;return yo.set(t,1),t}else return n}const RT=new RegExp(/^[A-Za-z0-9][-A-Za-z0-9\._\/]*$/);function Yx(n){return!!n.match(RT)}function DT(n){return n===parseInt(n.toString(),10)}function ms(n,e,t){e==null&&(e=0),t==null&&(t=n.length);let s=1;for(let o=e;o<t;++o)s*=n[o];return s}function Oo(n){if(n.length===0)return Number.NaN;let e=Number.POSITIVE_INFINITY;for(let t=0;t<n.length;t++){const s=n[t];s<e&&(e=s)}return e}function xs(n){if(n.length===0)return Number.NaN;let e=Number.NEGATIVE_INFINITY;for(let t=0;t<n.length;t++){const s=n[t];s>e&&(e=s)}return e}function Cn(n,e){if(e<n)throw new D(`end (${e}) < begin (${n}) is forbidden.`);const t=[];for(let s=n;s<e;++s)t.push(s);return t}let Oc;function it(){return Oc==null&&(Oc=mC().epsilon()),Oc}function $n(){return"channelsLast"}function _n(n,e){return oe(n,e)}function Mi(n,e=-1){const t=n.shape.slice();return e<0&&(e=t.length+e+1),t.splice(e,0,1),_(n,t)}function AT(n,e){return V(()=>{if(n.shape.length!==2)throw new D(`repeat() expects a rank-2 tensor, but received a rank-${n.shape.length} tensor.`);const t=Mi(n,1);return gu(t,[1,e,1])})}function FT(n){const e=[ms(n.shape)];return _(n,e)}function OT(n){if(n.rank<=1)throw new D(`batchFlatten requires a minimum rank of 2. Got rank: ${n.rank}.`);const e=[n.shape[0],ms(n.shape,1)];return _(n,e)}function js(n,e,t){return V(()=>{switch(n.rank){case 1:return Kh(n,e,t);case 2:return Jg(n,[e,0],[t,n.shape[1]]);case 3:return Xh(n,[e,0,0],[t,n.shape[1],n.shape[2]]);case 4:return Aa(n,[e,0,0,0],[t,n.shape[1],n.shape[2],n.shape[3]]);case 5:return ze(n,[e,0,0,0,0],[t,n.shape[1],n.shape[2],n.shape[3],n.shape[4]]);case 6:return ze(n,[e,0,0,0,0,0],[t,n.shape[1],n.shape[2],n.shape[3],n.shape[4],n.shape[5]]);default:throw new D(`sliceAlongFirstAxis() received an unsupported tensor rank: ${n.rank}`)}})}function _c(n,e,t){return V(()=>{switch(n.rank){case 1:return Kh(n,e,t);case 2:return Jg(n,[0,e],[n.shape[0],t]);case 3:return Xh(n,[0,0,e],[n.shape[0],n.shape[1],t]);case 4:return Aa(n,[0,0,0,e],[n.shape[0],n.shape[1],n.shape[2],t]);default:throw new D(`sliceAlongLastAxis() received an unsupported tensor rank: ${n.rank}`)}})}function ta(n,e,t,s){return V(()=>{switch(n.rank){case 1:return Kh(n,e,t);case 2:switch(s){case 1:return js(n,e,t);case 2:return _c(n,e,t);default:throw new D(`The axis is not within the rank of the tensor ${s}`)}case 3:switch(s){case 1:return js(n,e,t);case 2:return Xh(n,[0,e,0],[n.shape[0],t,n.shape[2]]);case 3:return _c(n,e,t);default:throw new D(`The axis is not within the rank of the tensor ${s}`)}case 4:switch(s){case 1:return js(n,e,t);case 2:return Aa(n,[0,e,0,0],[n.shape[0],t,n.shape[2],n.shape[3]]);case 3:return Aa(n,[0,0,e,0],[n.shape[0],n.shape[1],t,n.shape[3]]);case 4:return _c(n,e,t);default:throw new D(`The axis is not within the rank of the tensor ${s}`)}default:throw new D(`sliceAlongLastAxis() received an unsupported tensor rank: ${n.rank}`)}})}function Dd(n,e=-1){let t;return e<0&&(t=n[0].rank,t!==0?e=t:e=0),e===n[0].rank&&(e=-1),Mt(n,e)}function gf(n,e){switch(n.rank){case 1:return z$([n,e]);case 2:return W$([n,e],0);case 3:return G$([n,e],0);case 4:return j$([n,e],0);default:throw new D(`concatAlongFirstAxis() received an unsupported tensor rank: ${n.rank}`)}}function gu(n,e){if(Array.isArray(e)||(e=[e]),n.rank!==e.length)throw new D(`The length of input n (${e.length}) does not match the number of dimensions in input x (${n.rank})`);return xn(n,e)}function uc(n,e=0,t=1,s,o){return ek(n,e,t,s,o)}function Ln(n,e,t,s){if(n.rank<2||e.rank<2)throw new be(`dot requires both inputs to be rank >= 2 but got x shape = ${n.shape} and y shape = ${e.shape}`);if(e.rank>=3){const o=n.shape.slice(-1)[0],r=e.shape.slice(-2)[0];if(o!==r)throw new be(`If rank y >= 3, then the second last dim of y must equal the last dim of x but got x shape = ${n.shape} and  y shape = ${e.shape}`)}if(n.rank===2&&e.rank===2)return Jp({a:n,b:e,transposeA:!1,transposeB:!1,bias:s?xu(n.rank,s,$n()):null,activation:t});{const o=n.shape.slice(),r=o.pop();n=_(n,[-1,r]);const i=e.shape.slice(),a=i.pop(),l=i.pop(),c=[...i,a],u=Array.from({length:e.rank},(f,m)=>m===0?e.rank-2:m<=e.rank-2?m-1:m);e=_(Ie(e,u),[l,-1]);const h=[...o,...c];return _(Jp({a:n,b:e,transposeA:!1,transposeB:!1,bias:s?xu(n.rank,s,$n()):null,activation:t}),h)}}function Zx(n,e,t){return V(()=>(Array.isArray(e)?e=Ut(e,"int32"):e=oe(e,"int32"),Ph(n,e,t)))}function Pi(n){return A(n,n)}function xu(n,e,t){const s=e.shape;if(e.rank!==1&&e.rank!==n)throw new D(`Unexpected bias dimensions: ${e.rank}; expected it to be 1 or ${n}`);if(n===5){if(t==="channelsFirst")return s.length===1?_(e,[1,s[0],1,1,1]):_(e,[1,s[3],s[0],s[1],s[2]]);if(t==="channelsLast")return s.length===1?_(e,[1,1,1,1,s[0]]):_(e,[1].concat(s))}else if(n===4){if(t==="channelsFirst")return s.length===1?_(e,[1,s[0],1,1]):_(e,[1,s[2],s[0],s[1]]);if(t==="channelsLast")return s.length===1?_(e,[1,1,1,s[0]]):_(e,[1].concat(s))}else if(n===3){if(t==="channelsFirst")return s.length===1?_(e,[1,s[0],1]):_(e,[1,s[1],s[0]]);if(t==="channelsLast")return s.length===1?_(e,[1,1,s[0]]):_(e,[1].concat(s))}else if(n<3)return e;throw new D(`Unsupported input rank by biasAdd: ${e.rank}`)}function In(n,e,t){return V(()=>(t==null&&(t=$n()),et(t),Q(n,xu(n.rank,e,t))))}function _T(n,e=1){if(e!==1)throw new be(`Support for alpha values other than 1 (${e}) is not implemented yet.`);return sc(n)}function LT(n){return V(()=>he(n,Q(Tt(n),1)))}function Jx(n,e,t,s){return V(()=>Kk(n,e,t,s))}function MT(n){return V(()=>{const e=Q(.5,A(.2,n));return Zt(e,0,1)})}function Bi(n,e,t=!1){return t?n():e()}const PT=["fanIn","fanOut","fanAvg"],BT=["normal","uniform","truncatedNormal"];function zT(n){po(PT,"FanMode",n)}function VT(n){po(BT,"Distribution",n)}class un extends jo{fromConfigUsesCustomObjects(){return!1}getConfig(){return{}}}class Qx extends un{apply(e,t){return st(e,t)}}Qx.className="Zeros";Y(Qx);class Ad extends un{apply(e,t){return Ts(e,t)}}Ad.className="Ones";Y(Ad);class eb extends un{constructor(e){if(super(),typeof e!="object")throw new D(`Expected argument of type ConstantConfig but got ${e}`);if(e.value===void 0)throw new D(`config must have value set but got ${e}`);this.value=e.value}apply(e,t){return V(()=>A(Ee(this.value),Ts(e,t)))}getConfig(){return{value:this.value}}}eb.className="Constant";Y(eb);class tb extends un{constructor(e){super(),this.DEFAULT_MINVAL=-.05,this.DEFAULT_MAXVAL=.05,this.minval=e.minval||this.DEFAULT_MINVAL,this.maxval=e.maxval||this.DEFAULT_MAXVAL,this.seed=e.seed}apply(e,t){return Ri(e,this.minval,this.maxval,t,this.seed)}getConfig(){return{minval:this.minval,maxval:this.maxval,seed:this.seed}}}tb.className="RandomUniform";Y(tb);class nb extends un{constructor(e){super(),this.DEFAULT_MEAN=0,this.DEFAULT_STDDEV=.05,this.mean=e.mean||this.DEFAULT_MEAN,this.stddev=e.stddev||this.DEFAULT_STDDEV,this.seed=e.seed}apply(e,t){if(t=t||"float32",t!=="float32"&&t!=="int32")throw new be(`randomNormal does not support dType ${t}.`);return uc(e,this.mean,this.stddev,t,this.seed)}getConfig(){return{mean:this.mean,stddev:this.stddev,seed:this.seed}}}nb.className="RandomNormal";Y(nb);class sb extends un{constructor(e){super(),this.DEFAULT_MEAN=0,this.DEFAULT_STDDEV=.05,this.mean=e.mean||this.DEFAULT_MEAN,this.stddev=e.stddev||this.DEFAULT_STDDEV,this.seed=e.seed}apply(e,t){if(t=t||"float32",t!=="float32"&&t!=="int32")throw new be(`truncatedNormal does not support dType ${t}.`);return ex(e,this.mean,this.stddev,t,this.seed)}getConfig(){return{mean:this.mean,stddev:this.stddev,seed:this.seed}}}sb.className="TruncatedNormal";Y(sb);class ob extends un{constructor(e){super(),this.gain=e.gain!=null?e.gain:1}apply(e,t){return V(()=>{if(e.length!==2||e[0]!==e[1])throw new D("Identity matrix initializer can only be used for 2D square matrices.");return A(this.gain,Pg(e[0]))})}getConfig(){return{gain:this.gain}}}ob.className="Identity";Y(ob);function WT(n,e="channelsLast"){let t,s;if(et(e),n.length===2)t=n[0],s=n[1];else if([3,4,5].indexOf(n.length)!==-1){if(e==="channelsFirst"){const o=ms(n,2);t=n[1]*o,s=n[0]*o}else if(e==="channelsLast"){const o=ms(n,0,n.length-2);t=n[n.length-2]*o,s=n[n.length-1]*o}}else{const o=ms(n);t=Math.sqrt(o),s=Math.sqrt(o)}return[t,s]}class Ht extends un{constructor(e){if(super(),e.scale<0)throw new D(`scale must be a positive float. Got: ${e.scale}`);this.scale=e.scale==null?1:e.scale,this.mode=e.mode==null?"fanIn":e.mode,zT(this.mode),this.distribution=e.distribution==null?"normal":e.distribution,VT(this.distribution),this.seed=e.seed}apply(e,t){const s=WT(e),o=s[0],r=s[1];let i=this.scale;if(this.mode==="fanIn"?i/=Math.max(1,o):this.mode==="fanOut"?i/=Math.max(1,r):i/=Math.max(1,(o+r)/2),this.distribution==="normal"){const a=Math.sqrt(i);if(t=t||"float32",t!=="float32"&&t!=="int32")throw new be(`${this.getClassName()} does not support dType ${t}.`);return ex(e,0,a,t,this.seed)}else{const a=Math.sqrt(3*i);return Ri(e,-a,a,t,this.seed)}}getConfig(){return{scale:this.scale,mode:this.mode,distribution:this.distribution,seed:this.seed}}}Ht.className="VarianceScaling";Y(Ht);class Fd extends Ht{constructor(e){super({scale:1,mode:"fanAvg",distribution:"uniform",seed:e==null?null:e.seed})}getClassName(){return Ht.className}}Fd.className="GlorotUniform";Y(Fd);class Od extends Ht{constructor(e){super({scale:1,mode:"fanAvg",distribution:"normal",seed:e==null?null:e.seed})}getClassName(){return Ht.className}}Od.className="GlorotNormal";Y(Od);class _d extends Ht{constructor(e){super({scale:2,mode:"fanIn",distribution:"normal",seed:e==null?null:e.seed})}getClassName(){return Ht.className}}_d.className="HeNormal";Y(_d);class Ld extends Ht{constructor(e){super({scale:2,mode:"fanIn",distribution:"uniform",seed:e==null?null:e.seed})}getClassName(){return Ht.className}}Ld.className="HeUniform";Y(Ld);class Md extends Ht{constructor(e){super({scale:1,mode:"fanIn",distribution:"normal",seed:e==null?null:e.seed})}getClassName(){return Ht.className}}Md.className="LeCunNormal";Y(Md);class Pd extends Ht{constructor(e){super({scale:1,mode:"fanIn",distribution:"uniform",seed:e==null?null:e.seed})}getClassName(){return Ht.className}}Pd.className="LeCunUniform";Y(Pd);class rb extends un{constructor(e){super(),this.DEFAULT_GAIN=1,this.ELEMENTS_WARN_SLOW=2e3,this.gain=e.gain==null?this.DEFAULT_GAIN:e.gain,this.seed=e.seed}apply(e,t){return V(()=>{if(e.length<2)throw new be("Shape must be at least 2D.");if(t!=="int32"&&t!=="float32"&&t!==void 0)throw new TypeError(`Unsupported data type ${t}.`);t=t;const s=q(e.slice(0,-1)),o=e[e.length-1],r=s*o;r>this.ELEMENTS_WARN_SLOW&&console.warn(`Orthogonal initializer is being called on a matrix with more than ${this.ELEMENTS_WARN_SLOW} (${r}) elements: Slowness may result.`);const i=[Math.max(o,s),Math.min(o,s)],a=uc(i,0,1,t,this.seed),l=GS.qr(a,!1);let c=l[0];const h=l[1].flatten().stridedSlice([0],[Math.min(o,s)*Math.min(o,s)],[Math.min(o,s)+1]);return c=A(c,h.sign()),s<o&&(c=c.transpose()),A(Ee(this.gain),c.reshape(e))})}getConfig(){return{gain:this.gain,seed:this.seed}}}rb.className="Orthogonal";Y(rb);const xf={constant:"Constant",glorotNormal:"GlorotNormal",glorotUniform:"GlorotUniform",heNormal:"HeNormal",heUniform:"HeUniform",identity:"Identity",leCunNormal:"LeCunNormal",leCunUniform:"LeCunUniform",ones:"Ones",orthogonal:"Orthogonal",randomNormal:"RandomNormal",randomUniform:"RandomUniform",truncatedNormal:"TruncatedNormal",varianceScaling:"VarianceScaling",zeros:"Zeros"};function bf(n,e={}){return Li(n,sn.getMap().classNameMap,e,"initializer")}function qe(n){return Ed(n)}function Ge(n){if(typeof n=="string"){const e=n in xf?xf[n]:n;if(e==="GlorotNormal")return new Od;if(e==="GlorotUniform")return new Fd;if(e==="HeNormal")return new _d;if(e==="HeUniform")return new Ld;if(e==="LeCunNormal")return new Md;if(e==="LeCunUniform")return new Pd;{const t={};return t.className=e,t.config={},bf(t)}}else return n instanceof un?n:bf(n)}function bu(n){return Array.isArray(n)&&Array.isArray(n[0])}function Oa(n){return n.length===0?[]:Array.isArray(n[0])?n:[n]}function me(n){let e;if(Array.isArray(n)){if(n.length!==1)throw new D(`Expected Tensor length to be 1; got ${n.length}`);e=n[0]}else e=n;return e}function Ne(n){if(Array.isArray(n)&&Array.isArray(n[0])){if(n.length===1)return n=n,n[0];throw new D(`Expected exactly 1 Shape; got ${n.length}`)}else return n}function _a(n){let e=0;for(const t of n)t.shape.length===0?e+=1:e+=t.shape.reduce((s,o)=>s*o);return e}const yf="Variable";class UT{constructor(e,t="float32",s=yf,o=!0,r=null){this.dtype=t??"float32",this.shape=e.shape,this.id=jx(),s=s??yf,this.originalName=Kx(s),this.name=Xx(this.originalName),this.trainable_=o,this.constraint=r,this.val=Gk(e,this.trainable_,this.name,this.dtype)}read(){return this.assertNotDisposed(),this.val}write(e){return this.assertNotDisposed(),GT(this.val,e),this.val.id!==e.id&&(this.val.assign(e),this.constraint!=null&&this.val.assign(this.constraint.apply(this.val))),this}dispose(){this.assertNotDisposed(),this.val.dispose()}assertNotDisposed(){if(this.val.isDisposed)throw new Error(`LayersVariable ${this.name} is already disposed.`)}get trainable(){return this.trainable_}set trainable(e){this.trainable_=e,this.val.trainable=e}}function GT(n,e){if(n.shape.toString()!==e.shape.toString())throw new Error("Shape mismatch: "+JSON.stringify(n.shape)+" vs. "+JSON.stringify(e.shape))}function yu(n){return n.map(e=>e.read())}function Bd(n){n.forEach(e=>{e[0].write(e[1])})}class at{constructor(e){this.dtype=e.dtype,this.shape=e.shape,e.shape!=null?this.ndim=e.shape.length:this.ndim=e.ndim,this.maxNDim=e.maxNDim,this.minNDim=e.minNDim,this.axes=e.axes||{}}}class zn{constructor(e,t,s,o,r,i,a){this.dtype=e,this.shape=t,this.sourceLayer=s,this.inputs=o,this.callArgs=r,this.outputTensorIndex=a,this.id=jx(),i!=null&&(this.originalName=Kx(i),this.name=Xx(this.originalName)),this.rank=t.length}}let HT=0;class hc{constructor(e,t){this.callArgs=t,this.id=HT++,this.outboundLayer=e.outboundLayer,this.inboundLayers=e.inboundLayers,this.nodeIndices=e.nodeIndices,this.tensorIndices=e.tensorIndices,this.inputTensors=e.inputTensors,this.outputTensors=e.outputTensors,this.inputMasks=e.inputMasks,this.outputMasks=e.outputMasks,this.inputShapes=e.inputShapes,this.outputShapes=e.outputShapes;for(const s of e.inboundLayers)s?.outboundNodes.push(this);e.outboundLayer.inboundNodes.push(this)}getConfig(){const e=[];for(const t of this.inboundLayers)t!=null?e.push(t.name):e.push(null);return{outboundLayer:this.outboundLayer?this.outboundLayer.name:null,inboundLayers:e,nodeIndices:this.nodeIndices,tensorIndices:this.tensorIndices}}}let jT=0;class $e extends jo{constructor(e={}){super(),this._callHook=null,this._addedWeightNames=[],this._stateful=!1,this.id=jT++,this.activityRegularizer=null,this.inputSpec=null,this.supportsMasking=!1,this._trainableWeights=[],this._nonTrainableWeights=[],this._losses=[],this._updates=[],this._built=!1,this.inboundNodes=[],this.outboundNodes=[];let t=e.name;if(!t){const s=this.getClassName();t=Hn(s)+"_"+cc(s)}if(this.name=t,this.trainable_=e.trainable==null?!0:e.trainable,e.inputShape!=null||e.batchInputShape!=null){let s;if(e.batchInputShape!=null)s=e.batchInputShape;else if(e.inputShape!=null){let r=null;e.batchSize!=null&&(r=e.batchSize),s=[r].concat(e.inputShape)}this.batchInputShape=s;let o=e.dtype;o==null&&(o=e.inputDType),o==null&&(o="float32"),this.dtype=o}e.weights!=null?this.initialWeights=e.weights:this.initialWeights=null,this._refCount=null,this.fastWeightInitDuringBuild=!1}static nodeKey(e,t){return e.name+"_ib-"+t.toString()}getNodeAtIndex(e,t){if(this.inboundNodes.length===0)throw new on(`The layer has never been called and thus has no defined ${t}.`);if(this.inboundNodes.length<=e)throw new D(`Asked to get ${t} at node ${e}, but the layer has only ${this.inboundNodes.length} inbound nodes.`);return this.inboundNodes[e]}getInputAt(e){return Lt(this.getNodeAtIndex(e,"input").inputTensors)}getOutputAt(e){return Lt(this.getNodeAtIndex(e,"output").outputTensors)}get input(){if(this.inboundNodes.length>1)throw new Nn(`Layer ${this.name} has multiple inbound nodes, hence the notion of "layer input" is ill-defined. Use \`getInputAt(nodeIndex)\` instead.`);if(this.inboundNodes.length===0)throw new Nn(`Layer ${this.name} is not connected, no input to return.`);return Lt(this.getNodeAtIndex(0,"input").inputTensors)}get output(){if(this.inboundNodes.length===0)throw new Nn(`Layer ${this.name} has no inbound nodes.`);if(this.inboundNodes.length>1)throw new Nn(`Layer ${this.name} has multiple inbound nodes, hence the notion of "layer output" is ill-defined. Use \`getOutputAt(nodeIndex)\` instead.`);return Lt(this.getNodeAtIndex(0,"output").outputTensors)}get losses(){return this._losses}calculateLosses(){return this.losses.map(e=>e())}get updates(){return this._updates}get built(){return this._built}set built(e){this._built=e}get trainable(){return this.trainable_}set trainable(e){this._trainableWeights.forEach(t=>t.trainable=e),this.trainable_=e}get trainableWeights(){return this.trainable_?this._trainableWeights.filter(e=>e.trainable):[]}set trainableWeights(e){this._trainableWeights=e}get nonTrainableWeights(){return this.trainable?this._trainableWeights.filter(e=>!e.trainable).concat(this._nonTrainableWeights):this._trainableWeights.concat(this._nonTrainableWeights)}set nonTrainableWeights(e){this._nonTrainableWeights=e}get weights(){return this.trainableWeights.concat(this.nonTrainableWeights)}get stateful(){return this._stateful}resetStates(){if(!this.stateful)throw new Error("Cannot call the resetStates() method of a non-stateful Layer object.")}assertInputCompatibility(e){const t=Ae(e);if(this.inputSpec==null||this.inputSpec.length===0)return;const s=Ae(this.inputSpec);if(t.length!==s.length)throw new D(`Layer ${this.name} expects ${s.length} inputs, but it received ${t.length} input tensors. Input received: ${e}`);for(let o=0;o<t.length;o++){const r=t[o],i=s[o];if(i==null)continue;const a=r.rank;if(i.ndim!=null&&a!==i.ndim)throw new D(`Input ${o} is incompatible with layer ${this.name}: expected ndim=${i.ndim}, found ndim=${a}`);if(i.maxNDim!=null&&a>i.maxNDim)throw new D(`Input ${o} is incompatible with layer ${this.name}: expected max_ndim=${i.maxNDim}, found ndim=${a}`);if(i.minNDim!=null&&a<i.minNDim)throw new D(`Input ${o} is incompatible with layer ${this.name}: expected min_ndim=${i.minNDim}, found ndim=${a}.`);if(i.dtype!=null&&r.dtype!==i.dtype)throw new D(`Input ${o} is incompatible with layer ${this.name} : expected dtype=${i.dtype}, found dtype=${r.dtype}.`);if(i.axes){const l=r.shape;for(const c in i.axes){const u=Number(c),h=i.axes[c],d=u>=0?l[u]:l[l.length+u];if(h!=null&&[h,null].indexOf(d)===-1)throw new D(`Input ${o} is incompatible with layer ${this.name}: expected axis ${u} of input shape to have value ${h} but got shape ${l}.`)}}if(i.shape!=null)for(let l=0;l<i.shape.length;++l){const c=i.shape[l],u=r.shape[l];if(c!=null&&u!=null&&c!==u)throw new D(`Input ${o} is incompatible with layer ${this.name}: expected shape=${i.shape}, found shape=${r.shape}.`)}}}call(e,t){return e}invokeCallHook(e,t){this._callHook!=null&&this._callHook(e,t)}setCallHook(e){this._callHook=e}clearCallHook(){this._callHook=null}apply(e,t){t=t||{},this.assertNotDisposed();const s=Ae(e),o=XT(e),r=YT(e);if(o===r)throw new D("Arguments to apply() must be all SymbolicTensors or all Tensors");return Hs(this.name,()=>{if(!this.built){this.assertInputCompatibility(e);const i=[];for(const a of Ae(e))i.push(a.shape);this.build(Lt(i)),this.built=!0,this.initialWeights&&this.setWeights(this.initialWeights),this._refCount===null&&r&&(this._refCount=1)}if(this.assertInputCompatibility(e),r){let i=this.call(e,t);this.supportsMasking&&this.setMaskMetadata(e,i);const a=Ae(i),l=[];for(let c of a)s.indexOf(c)!==-1&&(c=c.clone()),l.push(c);if(i=Lt(l),this.activityRegularizer!=null)throw new be("Layer invocation in the presence of activity regularizer(s) is not supported yet.");return i}else{const i=qT(e),a=this.computeOutputShape(i);let l;const c=KT(e);if(this.warnOnIncompatibleInputShape(Array.isArray(e)?i[0]:i),a!=null&&a.length>0&&Array.isArray(a[0])?l=a.map((u,h)=>new zn(c,u,this,Ae(e),t,this.name,h)):l=new zn(c,a,this,Ae(e),t,this.name),this.addInboundNode(e,l,null,null,i,a,t),this._refCount++,this.activityRegularizer!=null)throw new be("Layer invocation in the presence of activity regularizer(s) is not supported yet.");return l}})}warnOnIncompatibleInputShape(e){if(this.batchInputShape!=null)if(e.length!==this.batchInputShape.length)console.warn(`The rank of the input tensor provided (shape: ${JSON.stringify(e)}) does not match that of the batchInputShape (${JSON.stringify(this.batchInputShape)}) of the layer ${this.name}`);else{let t=!1;this.batchInputShape.forEach((s,o)=>{s!=null&&e[o]!=null&&e[o]!==s&&(t=!0)}),t&&console.warn(`The shape of the input tensor (${JSON.stringify(e)}) does not match the expectation of layer ${this.name}: ${JSON.stringify(this.batchInputShape)}`)}}get outputShape(){if(this.inboundNodes==null||this.inboundNodes.length===0)throw new Nn(`The layer ${this.name} has never been called and thus has no defined output shape.`);const e=[];for(const t of this.inboundNodes){const s=JSON.stringify(t.outputShapes);e.indexOf(s)===-1&&e.push(s)}if(e.length===1){const t=this.inboundNodes[0].outputShapes;return Array.isArray(t)&&Array.isArray(t[0])&&t.length===1?t[0]:t}else throw new Nn(`The layer ${this.name} has multiple inbound nodes with different output shapes. Hence the notion of "output shape" is ill-defined for the layer.`)}countParams(){if(!this.built)throw new on(`You tried to call countParams() on ${this.name}, but the layer is not built yet. Build it first by calling build(batchInputShape).`);return _a(this.weights)}build(e){this.built=!0}getWeights(e=!1){return yu(e?this.trainableWeights:this.weights)}setWeights(e){V(()=>{const t=this.weights;if(t.length!==e.length)throw new D(`You called setWeights(weights) on layer "${this.name}" with a weight list of length ${e.length}, but the layer was expecting ${t.length} weights. Provided weights: ${e}...`);if(t.length===0)return;const s=[],o=yu(t);for(let r=0;r<o.length;++r){const i=o[r],a=t[r],l=e[r];if(!Re(i.shape,l.shape))throw new D(`Layer weight shape ${i.shape} not compatible with provided weight shape ${l.shape}`);s.push([a,l])}Bd(s)})}addWeight(e,t,s,o,r,i,a,l){if(this._addedWeightNames.indexOf(e)!==-1)throw new D(`Duplicate weight name ${e} for layer ${this.name}`);this._addedWeightNames.push(e),s==null&&(s="float32"),this.fastWeightInitDuringBuild&&(o=l!=null?l():Ge("zeros"));const c=o.apply(t,s),u=new UT(c,s,e,i,a);return c.dispose(),r!=null&&this.addLoss(()=>r.apply(u.read())),i==null&&(i=!0),i?this._trainableWeights.push(u):this._nonTrainableWeights.push(u),u}setFastWeightInitDuringBuild(e){this.fastWeightInitDuringBuild=e}addLoss(e){e==null||Array.isArray(e)&&e.length===0||(e=Ae(e),this._losses!==void 0&&this._losses!==null&&this.losses.push(...e))}computeOutputShape(e){return e}computeMask(e,t){if(!this.supportsMasking){if(t!=null)if(Array.isArray(t))t.forEach(s=>{if(s!=null)throw new TypeError(`Layer ${this.name} does not support masking, but was passed an inputMask.`)});else throw new TypeError(`Layer ${this.name} does not support masking, but was passed an inputMask.`);return null}return t}setMaskMetadata(e,t,s){if(!this.supportsMasking)return;const o=this.computeMask(e,s),r=Ae(t),i=Ae(o);if(r.length!==i.length)throw new Error(`${this.name} outputs ${r.length} tensors but ${r.length} masks for those tensors`);for(let a=0;a<r.length;a++)r[a].kerasMask=i[a]}addInboundNode(e,t,s,o,r,i,a=null){const l=Ae(e);t=Ae(t),s=Ae(s),o=Ae(o),r=Oa(r),i=Oa(i);const c=[],u=[],h=[];for(const d of l)c.push(d.sourceLayer),u.push(d.nodeIndex),h.push(d.tensorIndex);new hc({outboundLayer:this,inboundLayers:c,nodeIndices:u,tensorIndices:h,inputTensors:l,outputTensors:t,inputMasks:s,outputMasks:o,inputShapes:r,outputShapes:i},a);for(let d=0;d<t.length;d++)t[d].sourceLayer=this,t[d].nodeIndex=this.inboundNodes.length-1,t[d].tensorIndex=d}getConfig(){const e={name:this.name,trainable:this.trainable};return this.batchInputShape!=null&&(e.batchInputShape=this.batchInputShape),this.dtype!=null&&(e.dtype=this.dtype),e}disposeWeights(){return this.weights.forEach(e=>e.dispose()),this.weights.length}assertNotDisposed(){if(this._refCount===0)throw new Error(`Layer '${this.name}' is already disposed.`)}dispose(){if(!this.built)throw new Error(`Cannot dispose Layer ${this.name} because it has not been built yet.`);if(this._refCount===null)throw new Error(`Cannot dispose Layer ${this.name} because it has not been used yet.`);this.assertNotDisposed();let e=0;return--this._refCount===0&&(e=this.disposeWeights()),{refCountAfterDispose:this._refCount,numDisposedVariables:e}}}function qT(n){n=Ae(n);const e=[];for(const t of n)e.push(t.shape);return Lt(e)}function KT(n){return"float32"}function ib(n,e,t){if((e==null||t!=null&&t>0)&&(e=n.sourceLayer,t=n.nodeIndex),e.inboundNodes.length===0)return[n];{const s=e.inboundNodes[t];if(s.inboundLayers.length===0)return s.inputTensors;{const o=[];for(let r=0;r<s.inboundLayers.length;r++){const i=s.inputTensors[r],a=s.inboundLayers[r],l=s.nodeIndices[r],c=ib(i,a,l);for(const u of c)o.indexOf(u)===-1&&o.push(u)}return o}}}function XT(n){let e=!0;for(const t of Ae(n))if(!(t instanceof zn)){e=!1;break}return e}function YT(n){let e=!0;for(const t of Ae(n))if(t instanceof zn){e=!1;break}return e}class zi extends $e{constructor(e){if(super({dtype:e.dtype,name:e.name!=null?e.name:cc("input").toString()}),e.batchSize==null&&(e.batchSize=null),e.sparse==null&&(e.sparse=!1),this.trainable=!1,this.built=!0,this.sparse=e.sparse,e.inputShape!=null&&e.batchInputShape!=null)throw new D("Only provide the inputShape OR batchInputShape argument to inputLayer, not both at the same time.");let t=e.batchInputShape;if(t==null){if(e.inputShape==null)throw new D("An InputLayer should be passed either a `batchInputShape` or an `inputShape`.");t=[e.batchSize].concat(e.inputShape)}else if(e.batchSize!=null)throw new D("Cannot specify batchSize if batchInputShape is specified when creating an InputLayer.");const s=e.dtype||"float32";this.batchInputShape=t,this.dtype=s,this.inputSpec=[{shape:t}];const o=new zn(this.dtype,this.batchInputShape,this,[],{},this.name);o.nodeIndex=0,o.tensorIndex=0,new hc({outboundLayer:this,inboundLayers:[],nodeIndices:[],tensorIndices:[],inputTensors:[o],outputTensors:[o],inputMasks:[null],outputMasks:[null],inputShapes:[t],outputShapes:[t]})}apply(e,t){throw new D(`Cannot pass any input to an InputLayer's apply() method. InputLayer name: ${this.name}`)}dispose(){return{refCountAfterDispose:this._refCount,numDisposedVariables:0}}getConfig(){return{batchInputShape:this.batchInputShape,dtype:this.dtype,sparse:this.sparse,name:this.name}}}zi.className="InputLayer";Y(zi);function ab(n){if(n.batchShape==null&&n.shape==null)throw new Error("Please provide to Input either a `shape` or a `batchShape` argument. Note that `shape` does not include the batch dimension.");if(n.batchShape!=null&&n.shape!=null)throw new D("Please provide either a `shape` or `batchShape` argument to Input, but not both.");let e=n.batchShape;n.shape!=null&&e==null&&(e=[null].concat(n.shape));let t=n.dtype;return t==null&&(t="float32"),new zi({batchInputShape:e,name:n.name,dtype:t,sparse:n.sparse}).inboundNodes[0].outputTensors[0]}function ZT(n,e){if(n.dtype==null||n.dtype===e.dtype)return e;try{return oe(e,n.dtype)}catch{throw new D(`The dtype of the feed (${e.dtype}) can not be cast to the dtype of the key '${n.name}' (${n.dtype}).`)}}class us{constructor(e){if(this.id2Value={},this.id2Mask={},this.name2Id={},e instanceof us)for(const t in e.id2Value)this.id2Value[t]=e.id2Value[t],t in e.id2Mask&&(this.id2Mask[t]=e.id2Mask[t]);else{if(e==null)return;for(const t of e)this.add(t.key,t.value)}}add(e,t,s){if(this.id2Value[e.id]==null)this.id2Value[e.id]=ZT(e,t),this.name2Id[e.name]=e.id,s!=null&&(this.id2Mask[e.id]=s);else throw new D(`Duplicate key: name=${e.name}, id=${e.id}`);return this}addFeed(e){this.add(e.key,e.value)}hasKey(e){return this.id2Value[e.id]!=null}names(){return Object.keys(this.name2Id)}getValue(e){if(e instanceof zn){if(this.id2Value[e.id]==null)throw new D(`Nonexistent key: ${e.name}`);return this.id2Value[e.id]}else{const t=this.name2Id[e];if(t==null)throw new D(`Feed dict has no SymbolicTensor name: ${e}`);return this.id2Value[t]}}getMask(e){if(e instanceof zn){if(this.id2Value[e.id]==null)throw new D(`Nonexistent key: ${e.name}`);return this.id2Mask[e.id]}else{const t=this.name2Id[e];if(t==null)throw new D(`Feed dict has no SymbolicTensor name: ${e}`);return this.id2Mask[t]}}disposeMasks(){this.id2Mask!=null&&ve(this.id2Mask)}}const La=new Ux,Ma=new Ux;function JT(n){La?.setMaxEntries(n),Ma?.setMaxEntries(n)}function cr(n,e,t,s){const o=t==null?!1:t.training,r=Array.isArray(n),i=r?n:[n],a=i.map(f=>f.name),l=[],c=e.names();for(const f of a)c.indexOf(f)!==-1?l.push(e.getValue(f)):l.push(null);const u=a.join(",")+"|"+e.names().sort().join(",");let h=La.get(u),d;if(h==null){const f=QT(i,e);h=f.sorted,d=f.recipientCounts,La.put(u,h),Ma.put(u,d)}d={},o||Object.assign(d,Ma.get(u));const p=new us(e);for(let f=0;f<h.length;++f){const m=h[f],g=m.sourceLayer;if(g instanceof zi)continue;const x=[],b=[],w=[];let y=!1;for(const S of m.inputs){const I=p.getValue(S),$=p.getMask(S);x.push(I),b.push($),$!=null&&(y=!0),o||(d[S.name]--,d[S.name]===0&&!e.hasKey(S)&&a.indexOf(S.name)===-1&&!I.isDisposed&&S.sourceLayer.stateful!==!0&&w.push(I))}y&&(t=t||{},t.mask=b[0]);const C=Ae(g.apply(x,t));let v=null;g.supportsMasking&&(v=g.computeMask(x,b));const N=tE(m),T=Array.isArray(N)?N:[N];for(let S=0;S<T.length;++S){p.hasKey(T[S])||p.add(T[S],C[S],Array.isArray(v)?v[0]:v);const I=a.indexOf(T[S].name);I!==-1&&(l[I]=C[S])}o||ve(w)}return p.disposeMasks(),r?l:l[0]}function QT(n,e){k(n!=null&&n.length>0,()=>"Expected at least one fetch, got none");let t=[],s={};if(n.length===1){const o=wf(n[0],e);t=o.sorted,s=o.recipientMap}else{const o=new Set;for(const r of n){const{sorted:i,recipientMap:a}=wf(r,e);for(const l of i)o.has(l.name)||(t.push(l),o.add(l.name));for(const l in a)s[l]==null&&(s[l]=new Set),a[l].forEach(c=>s[l].add(c))}}return{sorted:t,recipientCounts:eE(s)}}function eE(n){const e={};for(const t in n)e[t]=n[t].size;return e}function wf(n,e){const t=new Set,s=[],o={};for(const a of e.names())t.add(a);const r=[],i=[];for(r.push(n);r.length>0;){const a=r[r.length-1];if(t.has(a.name)){r.pop();continue}const l=i[i.length-1]===r.length-1;if(a.inputs.length===0||l)r.pop(),s.push(a),t.add(a.name),l&&i.pop();else{i.push(r.length-1);for(const c of a.inputs)o[c.name]==null&&(o[c.name]=new Set),o[c.name].add(a.name),!t.has(c.name)&&r.push(c)}}return{sorted:s,recipientMap:o}}function tE(n){let e;if(n.sourceLayer.inboundNodes.length===1)e=n.sourceLayer.output;else{let t=null;for(let s=0;s<n.sourceLayer.inboundNodes.length;++s)for(const o of n.sourceLayer.inboundNodes[s].outputTensors)if(o.id===n.id){t=s;break}e=n.sourceLayer.getOutputAt(t)}return e}const nE=W();nE.registerFlag("TOPOLOGICAL_SORT_CACHE_MAX_ENTRIES",()=>100,JT);function zd(n,e){return V(()=>It(ue(A(n,n),e,!0)))}class Vi extends jo{getConfig(){return{}}}class lb extends Vi{constructor(e){super(),this.defaultMaxValue=2,this.defaultAxis=0,this.maxValue=e.maxValue!=null?e.maxValue:this.defaultMaxValue,this.axis=e.axis!=null?e.axis:this.defaultAxis}apply(e){return V(()=>{const t=zd(e,this.axis),s=Zt(t,0,this.maxValue);return A(e,he(s,Q(it(),t)))})}getConfig(){return{maxValue:this.maxValue,axis:this.axis}}}lb.className="MaxNorm";Y(lb);class cb extends Vi{constructor(e){super(),this.defaultAxis=0,this.axis=e.axis!=null?e.axis:this.defaultAxis}apply(e){return V(()=>he(e,Q(it(),zd(e,this.axis))))}getConfig(){return{axis:this.axis}}}cb.className="UnitNorm";Y(cb);class ub extends Vi{apply(e){return uo(e)}}ub.className="NonNeg";Y(ub);class hb extends Vi{constructor(e){super(),this.defaultMinValue=0,this.defaultMaxValue=1,this.defaultRate=1,this.defaultAxis=0,this.minValue=e.minValue!=null?e.minValue:this.defaultMinValue,this.maxValue=e.maxValue!=null?e.maxValue:this.defaultMaxValue,this.rate=e.rate!=null?e.rate:this.defaultRate,this.axis=e.axis!=null?e.axis:this.defaultAxis}apply(e){return V(()=>{const t=zd(e,this.axis),s=Q(A(this.rate,Zt(t,this.minValue,this.maxValue)),A(1-this.rate,t));return A(e,he(s,Q(it(),t)))})}getConfig(){return{minValue:this.minValue,maxValue:this.maxValue,rate:this.rate,axis:this.axis}}}hb.className="MinMaxNorm";Y(hb);const Cf={maxNorm:"MaxNorm",minMaxNorm:"MinMaxNorm",nonNeg:"NonNeg",unitNorm:"UnitNorm"};function lt(n){return Ed(n)}function $f(n,e={}){return Li(n,sn.getMap().classNameMap,e,"constraint")}function ct(n){if(n==null)return null;if(typeof n=="string"){const t={className:n in Cf?Cf[n]:n,config:{}};return $f(t)}else return n instanceof Vi?n:$f(n)}async function Os(n){if(n==null)return;const e=[],t=[],s=[];for(const o in n){const r=n[o];if(typeof r!="number"){const i=r;e.push(i.data()),t.push(o),s.push(i)}}if(e.length>0){const o=await Promise.all(e);for(let r=0;r<o.length;++r)n[t[r]]=o[r][0];ve(s)}}function db(n){if(n!=null)for(const e in n){const t=n[e];typeof t!="number"&&t.dispose()}}var vf;(function(n){n[n.SILENT=0]="SILENT",n[n.VERBOSE=1]="VERBOSE"})(vf||(vf={}));const sE=125;class $r{constructor(){this.validationData=null}setParams(e){this.params=e}async onEpochBegin(e,t){}async onEpochEnd(e,t){}async onBatchBegin(e,t){}async onBatchEnd(e,t){}async onTrainBegin(e){}async onTrainEnd(e){}setModel(e){}}class oE{constructor(e,t=10){e==null&&(e=[]),this.callbacks=e,this.queueLength=t}append(e){this.callbacks.push(e)}setParams(e){for(const t of this.callbacks)t.setParams(e)}setModel(e){for(const t of this.callbacks)t.setModel(e)}async onEpochBegin(e,t){t==null&&(t={});for(const s of this.callbacks)await s.onEpochBegin(e,t)}async onEpochEnd(e,t){t==null&&(t={});for(const s of this.callbacks)await s.onEpochEnd(e,t)}async onBatchBegin(e,t){t==null&&(t={});for(const s of this.callbacks)await s.onBatchBegin(e,t)}async onBatchEnd(e,t){t==null&&(t={});for(const s of this.callbacks)await s.onBatchEnd(e,t)}async onTrainBegin(e){e==null&&(e={});for(const t of this.callbacks)await t.onTrainBegin(e)}async onTrainEnd(e){e==null&&(e={});for(const t of this.callbacks)await t.onTrainEnd(e)}}class rE extends $r{constructor(){super()}async onEpochBegin(e){this.seen=0,this.totals={}}async onBatchEnd(e,t){t==null&&(t={});const s=t.size==null?0:t.size;this.seen+=s;for(const o in t){const r=t[o];if(typeof r=="number")this.totals.hasOwnProperty(o)||(this.totals[o]=0),this.totals[o]=this.totals[o]+r*s;else{let i;o in this.totals?i=this.totals[o]:this.totals[o]=0;const a=V(()=>Q(this.totals[o],A(r,s)));this.totals[o]=a,i?.dispose()}}}async onEpochEnd(e,t){if(t!=null)for(const s of this.params.metrics)this.totals[s]!=null&&(typeof this.totals[s]=="number"?t[s]=this.totals[s]/this.seen:V(()=>{const o=A(he(1,this.seen),this.totals[s]);t[s]=o,this.totals[s].dispose(),Fn(t[s])}))}}class iE extends $r{async onTrainBegin(e){this.epoch=[],this.history={}}async onEpochEnd(e,t){t==null&&(t={}),this.epoch.push(e);for(const s in t)this.history[s]==null&&(this.history[s]=[]),this.history[s].push(t[s])}async syncData(){const e=[],t=[],s=[];for(const r in this.history){const i=this.history[r];for(let a=0;a<i.length;++a)if(typeof i[a]!="number"){const l=i[a];e.push(l.data()),t.push(r),s.push(a)}}const o=await Promise.all(e);for(let r=0;r<o.length;++r)this.history[t[r]][s[r]].dispose(),this.history[t[r]][s[r]]=o[r][0]}}class aE extends $r{constructor(e,t){if(super(),this.currentEpoch=0,this.nowFunc=e.nowFunc,this.nextFrameFunc=e.nextFrameFunc||xx,this.yieldEvery=t||"auto",this.yieldEvery==="auto"&&(this.yieldEvery=sE),this.yieldEvery==="never"&&e.onYield!=null)throw new Error("yieldEvery is `never` but you provided an `onYield` callback. Either change `yieldEvery` or remove the callback");Xc(this.yieldEvery)&&(this.maybeWait=CT(this.maybeWait.bind(this),this.yieldEvery,this.nowFunc)),this.trainBegin=e.onTrainBegin,this.trainEnd=e.onTrainEnd,this.epochBegin=e.onEpochBegin,this.epochEnd=e.onEpochEnd,this.batchBegin=e.onBatchBegin,this.batchEnd=e.onBatchEnd,this.yield=e.onYield}async maybeWait(e,t,s){const o=[];this.yield!=null&&(await Os(s),o.push(this.yield(e,t,s))),o.push(this.nextFrameFunc()),await Promise.all(o)}async onEpochBegin(e,t){this.currentEpoch=e,this.epochBegin!=null&&(await Os(t),await this.epochBegin(e,t))}async onEpochEnd(e,t){const s=[];this.epochEnd!=null&&(await Os(t),s.push(this.epochEnd(e,t))),this.yieldEvery==="epoch"&&s.push(this.nextFrameFunc()),await Promise.all(s)}async onBatchBegin(e,t){this.batchBegin!=null&&(await Os(t),await this.batchBegin(e,t))}async onBatchEnd(e,t){const s=[];this.batchEnd!=null&&(await Os(t),s.push(this.batchEnd(e,t))),this.yieldEvery==="batch"?s.push(this.nextFrameFunc()):Xc(this.yieldEvery)&&s.push(this.maybeWait(this.currentEpoch,e,t)),await Promise.all(s)}async onTrainBegin(e){this.trainBegin!=null&&(await Os(e),await this.trainBegin(e))}async onTrainEnd(e){this.trainEnd!=null&&(await Os(e),await this.trainEnd(e))}}function pb(n,e){return n==null&&(n={}),n instanceof $r?[n]:Array.isArray(n)&&n[0]instanceof $r?n:Ae(n).map(s=>new aE(s,e))}class nn{constructor(){}static registerCallbackConstructor(e,t){k(e>=0&&Number.isInteger(e),()=>`Verbosity level is expected to be an integer >= 0, but got ${e}`),nn.checkForDuplicate(t),nn.constructors[e]==null&&(nn.constructors[e]=[]),nn.constructors[e].push(t)}static checkForDuplicate(e){for(const t in nn.constructors)nn.constructors[+t].forEach(o=>{if(o===e)throw new D("Duplicate callback constructor.")})}static clear(){nn.constructors={}}static createCallbacks(e){const t=[];for(const s in nn.constructors){const o=+s;e>=o&&t.push(...nn.constructors[o])}return t.map(s=>new s)}}nn.constructors={};function fb(n,e,t,s,o,r,i,a,l){const c=new iE,u=[new rE,...nn.createCallbacks(e)];n!=null&&u.push(...n),u.push(c);const h=new oE(u);return h.setParams({epochs:t,initialEpoch:s,samples:o,steps:r,batchSize:i,verbose:e,doValidation:a,metrics:l}),{callbackList:h,history:c}}function Kn(n,e={},t=!1){return Li(n,sn.getMap().classNameMap,e,"layer",t)}function Pa(n,e){return V(()=>{n.dtype!=="float32"&&(n=oe(n,"float32"));const t=ue(Pi(n),e,!0),s=nc(t.shape,it()),o=It(Ns(t,s));return he(n,o)})}function dc(n,e){return V(()=>nt(Pi(fe(e,n)),-1))}function Vd(n,e){return V(()=>nt(Tt(fe(e,n)),-1))}function Wd(n,e){return V(()=>{const t=fe(n,e),s=Zt(Tt(n),it(),Number.MAX_VALUE),o=Tt(he(t,s));return A(100,nt(o,-1))})}function lE(n,e){return V(()=>{const t=Zt(e,it(),Number.MAX_VALUE),s=Bn(Q(1,t)),o=Zt(n,it(),Number.MAX_VALUE),r=Bn(Q(1,o));return nt(Pi(fe(s,r)),-1)})}function cE(n,e){return V(()=>{const t=Ns(0,fe(1,A(n,e)));return nt(Pi(t),-1)})}function uE(n,e){return V(()=>{const t=Ns(0,fe(1,A(n,e)));return nt(t,-1)})}function hE(n,e){return V(()=>{const t=ue(A(n,e),-1),s=yn(A(fe(1,n),e),-1);return Ns(0,Q(1,fe(s,t)))})}function dE(n,e){return V(()=>{const t=Math.log(2),s=fe(e,n),o=fe(Q(s,Ei(A(-2,s))),t);return nt(o,-1)})}function vr(n,e,t=!1){return V(()=>{if(t)e=Yh(e);else{const s=ue(e,e.shape.length-1,!0);e=he(e,s)}return e=Zt(e,it(),1-it()),Ze(ue(A(oe(n,"float32"),Bn(e)),e.shape.length-1))})}function Ba(n,e,t=!1){return V(()=>{const s=oe(rc(FT(n)),"int32");e=Zt(e,it(),1-it());const o=e.shape,r=_(Ug(s,o[o.length-1]),o);return vr(r,e,t)})}function pE(n,e){if(!Re(n.shape,e.shape))throw new D(`logits and labels must have the same shape, but got shapes ${JSON.stringify(n.shape)} and ${JSON.stringify(e.shape)}`);return V(()=>{const t=uo(e),s=Ze(Tt(e));return Q(fe(t,A(e,n)),Bg(Pn(s)))})}function pc(n,e){return V(()=>{let t;return t=Zt(e,it(),1-it()),t=Bn(he(t,fe(1,t))),nt(pE(n,t),-1)})}function fE(n,e){return V(()=>{const t=Zt(n,it(),1),s=Zt(e,it(),1);return ue(A(n,Bn(he(t,s))),-1)})}function mE(n,e){return V(()=>{const t=Bn(Q(it(),e));return nt(fe(e,A(n,t)),-1)})}function mb(n,e){return V(()=>{const t=Pa(n,-1),s=Pa(e,-1),o=A(t,s);return Ze(ue(o,-1))})}const za={meanSquaredError:dc,meanAbsoluteError:Vd,meanAbsolutePercentageError:Wd,meanSquaredLogarithmicError:lE,squaredHinge:cE,hinge:uE,categoricalHinge:hE,logcosh:dE,categoricalCrossentropy:vr,sparseCategoricalCrossentropy:Ba,binaryCrossentropy:pc,kullbackLeiblerDivergence:fE,poisson:mE,cosineProximity:mb};function Lc(n){if(typeof n=="string"){if(n in za)return za[n];let e=`Unknown loss ${n}`;throw n.toLowerCase().includes("softmaxcrossentropy")&&(e=`Unknown loss ${n}. Use "categoricalCrossentropy" as the string name for tf.losses.softmaxCrossEntropy`),new D(e)}else return n}function gb(n,e){return V(()=>{const t=A(.5,ln(e)),s=_n(Jt(e,t),n.dtype);return nt(Mn(n,s),-1)})}function xb(n,e){return V(()=>_n(Mn(xr(n,-1),xr(e,-1)),"float32"))}function gE(n,e){return V(()=>oe(ue(Xn(Mn(n,1),Mn(e,1))),"float32"))}function xE(n,e){return V(()=>oe(ue(Xn(Mn(n,0),Mn(e,1))),"float32"))}function bE(n,e){return V(()=>{const t=gE(n,e),s=xE(n,e),o=Q(t,s);return oe(Dt(Jt(o,0),he(t,o),0),"float32")})}function yE(n,e){return pc(n,e)}function wE(n,e){return n.rank===e.rank&&(n=Di(n,[n.rank-1])),e=xr(e,-1),e.dtype!==n.dtype&&(e=oe(e,n.dtype)),oe(Mn(n,e),"float32")}const CE=dc,$E=dc,vE=Vd,IE=Vd,kE=Wd,SE=Wd,bb=vr,NE=mb,yb=Ba,Va={binaryAccuracy:gb,categoricalAccuracy:xb,precision:bE,categoricalCrossentropy:bb,sparseCategoricalCrossentropy:yb,mse:CE,MSE:$E,mae:vE,MAE:IE,mape:kE,MAPE:SE,cosine:NE};function TE(n){if(typeof n=="string"&&n in Va)return Va[n];if(typeof n!="string"&&n!=null)return n;throw new D(`Unknown metric ${n}`)}function na(n){if(Tn(n!==null,`Unknown LossOrMetricFn ${n}`),typeof n=="string")return n;{let e;for(const t of Object.keys(za))if(za[t]===n){e=t;break}if(e!==void 0)return e;for(const t of Object.keys(Va))if(Va[t]===n){e=t;break}return e!==void 0?e:n.name}}function EE(n){const e={Adagrad:()=>as.adagrad(.01),Adadelta:()=>as.adadelta(1,.95,it()),Adam:()=>as.adam(.001,.9,.999,it()),Adamax:()=>as.adamax(.002,.9,.999,it(),0),RMSProp:()=>as.rmsprop(.001,.9,0,it()),SGD:()=>as.sgd(.01)};if(e.adagrad=e.Adagrad,e.adadelta=e.Adadelta,e.adam=e.Adam,e.adamax=e.Adamax,e.rmsprop=e.RMSProp,e.sgd=e.SGD,n in e)return e[n]();throw new D(`Unknown Optimizer ${n}`)}const If=1*1024*1024;function kf(n,e,t=!1){if(n==null||typeof n!="object"||Object.getPrototypeOf(n)!==Object.prototype||!wu(n))throw new Error("User-defined metadata is expected to be a JSON object, but is not.");if(t){const s=JSON.stringify(n);s.length>If&&console.warn(`User-defined metadata of model "${e}" is too large in size (length=${s.length} when serialized). It is not recommended to store such large objects in user-defined metadata. Please make sure its serialized length is <= ${If}.`)}}function wu(n){if(n===null)return!0;if(typeof n=="object")if(Object.getPrototypeOf(n)===Object.prototype){const e=Object.keys(n);for(const t of e)if(typeof t!="string"||!wu(n[t]))return!1;return!0}else if(Array.isArray(n)){for(const e of n)if(!wu(e))return!1;return!0}else return!1;else{const e=typeof n;return e==="string"||e==="number"||e==="boolean"}}function RE(n,e,t,s=console.log){const o=AE(n),r=["Layer (type)","Input Shape","Output shape","Param #"];o?(e=e||90,t=t||[.32,.61,.89,1]):(e=e||115,t=t||[.24,.48,.7,.8,1]),t[t.length-1]<=1&&(t=t.map(u=>Math.floor(e*u)));let i;if(!o){r.push("Receives inputs"),i=[];for(const u in n.nodesByDepth)i.push(...n.nodesByDepth[u])}s("_".repeat(e)),Wa(r,t,s),s("=".repeat(e));const a=n.layers;for(let u=0;u<a.length;++u)o?FE(a[u],t,s):OE(a[u],t,i,s),s((u===a.length-1?"=":"_").repeat(e));n.checkTrainableWeightsConsistency();const l=DE(n),c=_a(n.nonTrainableWeights);s(`Total params: ${l+c}`),s(`Trainable params: ${l}`),s(`Non-trainable params: ${c}`),s("_".repeat(e))}function DE(n){let e;return n.collectedTrainableWeights!=null?e=_a(n.collectedTrainableWeights):e=_a(n.trainableWeights),e}function AE(n){let e=!0;const t=[],s=[];for(const o in n.nodesByDepth)t.push(n.nodesByDepth[o]);for(const o of t){if(o.length>1||o.length===1&&o[0].inboundLayers.length>1){e=!1;break}s.push(...o)}if(e)for(const o of n.layers){let r=!1;for(const i of o.inboundNodes)if(s.indexOf(i)!==-1)if(r){e=!1;break}else r=!0;if(!e)break}return e}function Wa(n,e,t=console.log){let s="";for(let o=0;o<n.length;++o)o>0&&(s=s.slice(0,s.length-1)+" "),s+=n[o],s=s.slice(0,e[o]),s+=" ".repeat(e[o]-s.length);t(s)}function FE(n,e,t){let s,o;try{o=n.inboundNodes.map(l=>JSON.stringify(l.inputShapes)).join(",")}catch{o="multiple"}try{s=JSON.stringify(n.outputShape)}catch{s="multiple"}const r=n.name,i=n.getClassName(),a=[`${r} (${i})`,o,s,n.countParams().toString()];Wa(a,e,t)}function OE(n,e,t,s){let o,r;try{r=n.inboundNodes.map(h=>JSON.stringify(h.inputShapes)).join(",")}catch{r="multiple"}try{o=JSON.stringify(n.outputShape)}catch{o="multiple"}const i=[];for(const h of n.inboundNodes)if(!(t!=null&&t.length>0&&t.indexOf(h)===-1))for(let d=0;d<h.inboundLayers.length;++d){const p=h.inboundLayers[d].name,f=h.nodeIndices[d],m=h.tensorIndices[d];i.push(`${p}[${f}][${m}]`)}const a=n.name,l=n.getClassName(),c=i.length===0?"":i[0],u=[`${a} (${l})`,r,o,n.countParams().toString(),c];Wa(u,e,s);for(let h=1;h<i.length;++h)Wa(["","","","",i[h]],e,s)}function wb(n,e,t){return(n==="inboundNodes"||n==="outputLayers"||n==="inputLayers")&&e===0&&typeof t=="string"}function Cu(n,e){if(n===null)return null;if(typeof n=="string")return Bs(n);if(typeof n=="number"||typeof n=="boolean")return n;if(n instanceof Array){const t=[],s=n.length;for(let o=0;o<s;++o){const r=n[o];wb(e,o,r)?t.push(r):t.push(Cu(r,e))}return t}else{const t={};for(const s of Object.keys(n)){const o=n[s];if(s==="name"&&typeof o=="string")t[s]=o;else{const r=Bs(s);t[r]=Cu(o,r)}}return t}}function $u(n,e){if(n==null)return null;if(typeof n=="string")return Hn(n);if(typeof n=="number"||typeof n=="boolean")return n;if(n instanceof Array){const t=[],s=n.length;for(let o=0;o<s;++o){const r=n[o];wb(e,o,r)?t.push(r):t.push($u(r,e))}return t}else{const t={};for(const s of Object.keys(n)){const o=n[s],r=Hn(s);(s==="name"||s==="className")&&typeof o=="string"?t[r]=o:t[r]=$u(o,s)}return t}}const Cb="4.22.0";const _E=n=>{const e=Object.keys(n);if(e.length===0)return!1;const t=e[0].split("/");return!isNaN(parseInt(t[t.length-1],10))};class fn extends $e{constructor(e){if(super({}),this.containerNodes=new Set,this.name=e.name,this.name==null){const b=this.getClassName().toLowerCase();this.name=cc(b)}if(this.supportsMasking=!1,this.trainable_=!0,Array.isArray(e.inputs)?this.inputs=e.inputs.slice():this.inputs=[e.inputs],Array.isArray(e.outputs)?this.outputs=e.outputs.slice():this.outputs=[e.outputs],fs(this.inputs).length!==this.inputs.length)throw new D(`The list of inputs passed to the model is redundant. All inputs should only appear once. Found: ${this.inputs.map(b=>b.name)}`);fs(this.outputs).length!==this.outputs.length&&console.warn(`The list of outputs passed to the model is redundant. All outputs should only appear once. Found: ${this.outputs.map(b=>b.name)}`),this.inputLayers=[],this.inputLayersNodeIndices=[],this.inputLayersTensorIndices=[],this.outputLayers=[],this.outputLayersNodeIndices=[],this.outputLayersTensorIndices=[],this.layers=[],this.internalContainerRefs=[];for(const b of this.outputs){const w=b.sourceLayer,y=b.nodeIndex,C=b.tensorIndex;this.outputLayers.push(w),this.outputLayersNodeIndices.push(y),this.outputLayersTensorIndices.push(C)}for(const b of this.inputs){const w=b.sourceLayer,y=b.nodeIndex,C=b.tensorIndex;Tn(y===0,"input layer has >1 nodes"),Tn(C===0,"input layer has >1 tensors"),this.inputLayers.push(w),this.inputLayersNodeIndices.push(y),this.inputLayersTensorIndices.push(C)}this.inputNames=[],this.outputNames=[],this.feedInputShapes=[],this.feedInputNames=[],this.feedOutputNames=[];for(let b=0;b<this.inputLayers.length;b++){const w=this.inputLayers[b];if(!(w instanceof zi))throw new TypeError(`Input layers to a LayersModel must be InputLayer objects. Received inputs: ${e.inputs}. Input ${b} (0-based) originates from layer type ${w.getClassName()}.`);this.inputNames.push(w.name),this.feedInputShapes.push(w.batchInputShape),this.feedInputNames.push(w.name)}for(const b of this.outputLayers)this.outputNames.push(b.name);this.internalInputShapes=this.inputs.map(b=>b.shape),this.internalOutputShapes=this.outputs.map(b=>b.shape);const t={},s={},o={},r={},i={},a=[],l=(b,w,y,C,v,N)=>{(C==null||v==null||N==null)&&(C=b.sourceLayer,v=b.nodeIndex,N=b.tensorIndex);const T=C.inboundNodes[v];if(y.indexOf(T)!==-1)throw new on(`The tensor ${b.name} at layer "${C.name}" is part of a cycle.`);if(w.indexOf(T)!==-1)return;this.containerNodes.add(fn.nodeKey(C,v)),C.id in i||(i[C.id]=Object.keys(i).length),y.indexOf(T)===-1&&y.push(T);const S=T.inboundLayers.length;for(let I=0;I<S;I++){const $=T.inputTensors[I],R=T.inboundLayers[I],O=T.nodeIndices[I],P=T.tensorIndices[I];l($,w,y,R,O,P)}for(w.push(T);y.indexOf(T)>=0;)y.splice(y.indexOf(T),1);a.push(T)},c=[],u=[];for(const b of this.outputs)l(b,c,u);const h=a.slice().reverse();for(const b of h){s[b.id]=b,b.id in t||(t[b.id]=0);let w=t[b.id];const y=o[b.outboundLayer.id]==null?0:o[b.outboundLayer.id];w=Math.max(w,y),o[b.outboundLayer.id]=w,r[b.outboundLayer.id]=b.outboundLayer,t[b.id]=w;for(let C=0;C<b.inboundLayers.length;C++){const v=b.inboundLayers[C],N=b.nodeIndices[C],T=v.inboundNodes[N],S=t[T.id]==null?0:t[T.id];t[T.id]=Math.max(w+1,S),s[T.id]=T}}const d={};for(const b in t){const w=t[b];w in d||(d[w]=[]),d[w].push(s[b])}const p={};for(const b in o){const w=o[b];w in p||(p[w]=[]),p[w].push(r[b])}let f=Object.keys(p).map(b=>parseInt(b,10)).sort(Qi);this.layers=[];for(const b of f){const w=p[b];w.sort((y,C)=>{const v=i[y.id],N=i[C.id];return v<N?-1:v>N?1:0});for(const y of w)y instanceof fn&&this.internalContainerRefs.push(y),this.layers.push(y)}this.layersByDepth=p,f=Object.keys(d).map(b=>parseInt(b,10)).sort(Qi);const m=this.inputs.slice(),g=[];for(const b of f)for(const w of d[b]){const y=w.outboundLayer;if(y!=null){for(const C of w.inputTensors)if(m.indexOf(C)===-1)throw new on(`Graph disconnected: cannot obtain value for tensor ${C} at layer "${y.name}". The following previous layers were accessed without issue: ${g}`);for(const C of w.outputTensors)m.push(C);g.push(y.name)}}this.nodesByDepth=d;const x=this.layers.map(b=>b.name);for(const b of x){const w=x.filter(y=>y===b).length;if(w!==1)throw new on(`The name "${b}" is used ${w} times in the model. All layer names should be unique. Layer names: `+JSON.stringify(x))}this.outboundNodes=[],this.inboundNodes=[],new hc({outboundLayer:this,inboundLayers:[],nodeIndices:[],tensorIndices:[],inputTensors:this.inputs,outputTensors:this.outputs,inputMasks:this.inputs.map(b=>null),outputMasks:this.outputs.map(b=>null),inputShapes:this.inputs.map(b=>b.shape),outputShapes:this.outputs.map(b=>b.shape)}),this.built=!0,this._refCount=1}assertNotDisposed(){if(this._refCount===0)throw new Error(`Container '${this.name}' is already disposed.`)}dispose(){this.assertNotDisposed();const e={refCountAfterDispose:null,numDisposedVariables:0};if(--this._refCount===0){for(const t of this.layers)e.numDisposedVariables+=t.dispose().numDisposedVariables;for(const t of this.internalContainerRefs)e.numDisposedVariables+=t.dispose().numDisposedVariables}return e.refCountAfterDispose=this._refCount,e}get trainable(){return this.trainable_}set trainable(e){this.layers.forEach(t=>{t._trainableWeights.forEach(s=>s.trainable=e)}),this.trainable_=e}get trainableWeights(){if(this._trainableWeights.length>0)throw new D("Container instance unexpectedly contains _trainableWeights.The trainable weights of a Container are a union of the trainable weights of its consituent Layers. Its own _trainableWeights must remain an empty Array.");if(!this.trainable)return[];let e=[];for(const t of this.layers)e=e.concat(t.trainableWeights);return e}get nonTrainableWeights(){const e=[];for(const t of this.layers)e.push(...t.nonTrainableWeights);if(!this.trainable){const t=[];for(const s of this.layers)t.push(...s.trainableWeights);return t.concat(e)}return e}get weights(){return this.trainableWeights.concat(this.nonTrainableWeights)}loadWeights(e,t=!0){const s={};let o=0;const r=_E(e);r&&this.parseWeights(e);for(const a of this.layers)for(const[l,c]of a.weights.entries()){const u=r?`${c.name.split("/").slice(0,-1).join("/")+"/"}${l}`:c.originalName;if(s[u]!=null)throw new D(`Duplicate weight name: ${u}`);s[u]=c,o++}const i=[];for(const a in e){let l=a;if(s[a]==null){const c=a.split("/");l=c.slice(0,-2).concat([c[c.length-1]]).join("/")}if(s[l]!=null)i.push([s[l],e[a]]);else if(t)throw new D(`Provided weight data has no target variable: ${a}`);delete s[l]}if(t){const a=[];for(const l in s)a.push(l);if(a.length>0)throw new D(`${a.length} of ${o} weights are not set: ${a}`)}Bd(i)}parseWeights(e){for(const t in Object.keys(e)){const s=t.split("/"),o=["vars","layer_checkpoint_dependencies"],r=s.map(i=>i.startsWith("_")?i.slice(1):i).filter(i=>!o.includes(i)).join("/");r!==t&&(e[r]=e[t],delete e[t])}}updatedConfig(){const e=this.getConfig(),t={};return t.className=this.getClassName(),t.config=e,t.kerasVersion=`tfjs-layers ${Cb}`,t.backend="TensorFlow.js",t}toJSON(e,t=!0){const s=$u(this.updatedConfig());return t?JSON.stringify(s):s}call(e,t){return V(()=>{e=Ae(e);const s=new us;for(let o=0;o<this.inputs.length;++o)s.add(this.inputs[o],e[o]);return cr(this.outputs,s,t)})}computeMask(e,t){return V(()=>{e=Ae(e);let s;return t==null?s=oo(null,e.length):s=Ae(t),this.runInternalGraph(e,s)[1]})}computeOutputShape(e){const t=Oa(e);if(t.length!==this.inputLayers.length)throw new D(`Invalid inputShape argument ${e}: model has ${this.inputLayers.length} tensor inputs.`);const s={};for(let a=0;a<t.length;a++){const l=this.inputLayers[a],c=t[a],u=l.name+"_0_0";s[u]=c}const o=Object.keys(this.nodesByDepth).map(a=>parseInt(a,10)).sort(Qi);if(o.length>1)for(const a of o){const l=this.nodesByDepth[a];for(const c of l){const u=c.outboundLayer;if(this.inputLayers.map(m=>m.id).indexOf(u.id)!==-1)continue;const h=[];for(let m=0;m<c.inboundLayers.length;m++){const g=c.inboundLayers[m],x=c.nodeIndices[m],b=c.tensorIndices[m],w=`${g.name}_${x}_${b}`,y=s[w];h.push(y)}const d=u.computeOutputShape(Lt(h)),p=Oa(d),f=u.inboundNodes.indexOf(c);for(let m=0;m<p.length;m++){const g=`${u.name}_${f}_${m}`;s[g]=p[m]}}}const r=[],i=[];for(let a=0;a<this.outputLayers.length;a++){const l=this.outputLayers[a],c=this.outputLayersNodeIndices[a],u=this.outputLayersTensorIndices[a],h=`${l.name}_${c}_${u}`;i.push(h)}for(let a=0;a<i.length;a++){const l=i[a];Tn(l in s),r.push(s[l])}return Lt(r)}runInternalGraph(e,t){t==null&&(t=oo(null,e.length));const s={};for(let l=0;l<this.inputs.length;++l){const c=this.inputs[l],u=e[l],h=t[l];s[c.id]=[u,h]}const o=Object.keys(this.nodesByDepth).map(l=>parseInt(l,10)).sort(Qi);for(const l of o){const c=this.nodesByDepth[l];for(const u of c){const h=u.outboundLayer,d=u.inputTensors,p=u.outputTensors,f=new Array;for(const m of d)m.id in s&&f.push(s[m.id]);if(f.length===d.length){let m={},g,x,b,w;if(u.callArgs!=null&&(m=u.callArgs),f.length===1){const[y,C]=f[0];m.mask==null&&(m.mask=C),b=Ae(h.call(y,m)),w=Ae(h.computeMask(y,C)),g=[y],x=[C]}else g=f.map(y=>y[0]),x=f.map(y=>y[1]),m.mask==null&&(m.mask=x),b=Ae(h.call(g,m)),w=Ae(h.computeMask(g,x));if(h.activityRegularizer)throw new be("LayersModel invocation with concrete Tensor value(s) in the presence of activity regularizer(s) is not supported yet.");for(let y=0;y<p.length;++y){const C=p[y],v=b[y],N=w[y];s[C.id]=[v,N]}}}}const r=[],i=[],a=[];for(const l of this.outputs){Tn(l.id in s,`Could not compute output ${l.name} : ${l.id}`);const[c,u]=s[l.id];a.push(c.shape),r.push(c),i.push(u)}return[r,i,a]}buildNodeConversionMap(e){const t={};let s;for(const o of this.layers){s=o instanceof fn?1:0;for(let r=0;r<o.inboundNodes.length;r++){const i=fn.nodeKey(o,r);this.containerNodes.has(i)&&(t[i]=s,s+=1)}}return t}getLayer(e,t){if(t!=null)return this.findLayer(t);if(e==null)throw new D("Provide either a layer name or layer index");if(typeof e=="number")return this.findLayer(e);for(const s of this.layers)if(s.name===e)return s;throw new D(`No such layer: ${e}`)}findLayer(e){if(this.layers.length<=e)throw new D(`Was asked to retrieve layer at index ${e}, but model only has ${this.layers.length} layer(s).`);return this.layers[e]}calculateLosses(){return V(()=>{const e=[];for(const t of this.layers)for(let s=0;s<t.inboundNodes.length;++s){const o=fn.nodeKey(t,s);this.containerNodes.has(o)&&e.push(...t.calculateLosses())}return e})}getConfig(){const e={name:this.name},t=this.buildNodeConversionMap(this.layers),s=[];for(const i of this.layers){const a=i.getClassName(),l=i.getConfig(),c=[];for(let h=0;h<i.inboundNodes.length;h++){const d=i.inboundNodes[h],p=fn.nodeKey(i,h);let f={};if(this.containerNodes.has(p)){if(d.callArgs)try{JSON.stringify(d.callArgs),f=d.callArgs}catch{console.warn(`Layer ${i.name} was passed non-serializable keyword arguments: ${d.callArgs}. They will not be included in the serialized model (and thus will be missing at deserialization time).`),f={}}if(d.inboundLayers.length>0){const m=[];for(let g=0;g<d.inboundLayers.length;g++){const x=d.inboundLayers[g],b=d.nodeIndices[g],w=d.tensorIndices[g],y=fn.nodeKey(x,b);let C=t[y];C==null&&(C=0),m.push([x.name,C,w,f])}c.push(m)}}}const u={};u.name=i.name,u.className=a,u.config=l,u.inboundNodes=c,s.push(u)}e.layers=s;const o=[];for(let i=0;i<this.inputLayers.length;i++){const a=this.inputLayers[i],l=this.inputLayersNodeIndices[i],c=fn.nodeKey(a,l);if(!this.containerNodes.has(c))continue;let u=t[c];u==null&&(u=0);const h=this.inputLayersTensorIndices[i];o.push([a.name,u,h])}e.inputLayers=o;const r=[];for(let i=0;i<this.outputLayers.length;i++){const a=this.outputLayers[i],l=this.outputLayersNodeIndices[i],c=fn.nodeKey(a,l);if(!this.containerNodes.has(c))continue;let u=t[c];u==null&&(u=0);const h=this.outputLayersTensorIndices[i];r.push([a.name,u,h])}return e.outputLayers=r,e}static fromConfig(e,t,s={},o=!1){const r={},i={};function a(g,x){g.name in i?i[g.name].push(x):i[g.name]=[x]}function l(g,x){const b=[];let w;for(const y of x){const C=y[0],v=y[1],N=y[2];if(w=y[3]==null?{}:y[3],!(C in r)){a(g,x);return}const T=r[C];if(T.inboundNodes.length<=v){a(g,x);return}const S=T.inboundNodes[v];b.push(S.outputTensors[N])}b.length>0&&g.apply(Lt(b),w)}function c(g){const x=g.name,b=Kn(g,t.customObjects!=null?t.customObjects:{});b.setFastWeightInitDuringBuild(o),r[x]=b,g.inboundNodes.forEach(y=>{if(!(y instanceof Array))throw new D(`Corrupted configuration, expected array for nodeData: ${y}`);a(b,y)})}const u=t.name,h=t.layers;for(const g of h)c(g);for(;!wT(i);)for(const g of h){const x=r[g.name];if(x.name in i){const b=i[x.name];delete i[x.name];for(const w of b)l(x,w)}}const d=[],p=[],f=t.inputLayers;for(const g of f){const x=g[0],b=g[1],w=g[2];Tn(x in r);const C=r[x].inboundNodes[b].outputTensors;d.push(C[w])}const m=t.outputLayers;for(const g of m){const x=g[0],b=g[1],w=g[2];Tn(x in r);const C=r[x].inboundNodes[b].outputTensors;p.push(C[w])}return new e({inputs:d,outputs:p,name:u})}get stateful(){if(this._stateful)throw new D("Container instance unexpectedly has _stateful = true. The statefulness of a Container is determined by the Layers it contains. Its _stateful property must remain the default false.");for(const e of this.layers)if(e.stateful)return!0;return!1}resetStates(){V(()=>{this.layers.forEach(e=>{e.stateful&&e.resetStates()})})}}function LE(n,e,t){const s=e.length;if(n==null||Array.isArray(n)&&n.length===0)return e.map(o=>null);if(s===1)return Array.isArray(n)&&n.length===1?n:typeof n=="object"&&e[0]in n?[n[e[0]]]:[n];if(Array.isArray(n)){if(n.length!==s)throw new Error(`Provided ${t} is an array of ${n.length} element(s), but the model has ${s} outputs. Make sure a set of weights is provided for each model output.`);return n}else if(typeof n=="object"&&Object.keys(n).length>0&&typeof n[Object.keys(n)[0]]=="object"){const o=[];return e.forEach(r=>{r in n?o.push(n[r]):o.push(null)}),o}else throw new Error(`The model has multiple (${s}) outputs, so ${t} must be either an array with ${s} elements or an object with ${e} keys. Provided ${t} not understood: ${JSON.stringify(n)}`)}function $b(n,e){return LE(n,e,"classWeight")}async function vb(n,e,t,s){if(t!=null){const o=V(()=>{if(n.shape.length===1)return Gs(n);if(n.shape.length===2){if(n.shape[1]>1)return xr(n,1);if(n.shape[1]===1)return _(n,[n.shape[0]]);throw new Error(`Encountered unexpected last-dimension size (${n.shape[1]}) during handling of class weights. The size is expected to be >= 1.`)}else throw new Error(`Unexpected rank of target (y) tensor (${n.rank}) during handling of class weights. The rank is expected to be 1 or 2.`)}),r=Array.from(await o.data());ve(o);const i=[];return r.forEach(a=>{if(t[a]==null)throw new Error(`classWeight must contain all classes in the training data. The class ${a} exists in the data but not in classWeight`);i.push(t[a])}),Ut(i,"float32")}else return null}function ME(n,e){return A(n,e)}const PE=32;function Ib(n,e){let t,s;const o=e;t=o.xs,s=o.ys,k(t!=null&&s!=null,()=>`A Dataset iterator for fitDataset() is expected to generate objects of the form \`{xs: xVal, ys: yVal}\`, where the two values may be \`tf.Tensor\`, an array of Tensors, or a map of string to Tensor.  The provided Dataset instead generates ${e}`);const r=Sf("input",n.inputNames,t),i=Sf("output",n.outputNames,s),a=r[0].shape[0];k(r.length===n.inputs.length,()=>`LayersModel has ${n.inputs.length} inputs, but the dataset provides ${r.length} inputs.  (Expected input keys: ${JSON.stringify(n.inputNames)})`),k(i.length===n.outputs.length,()=>`LayersModel has ${n.outputs.length} outputs, but the dataset provides ${i.length} outputs.  (Expected output keys: ${JSON.stringify(n.outputNames)})`);for(let l=0;l<r.length;l++)k(r[l].shape[0]===a,()=>`Batch size mismatch: input ${n.inputNames[l]} has ${r[l].shape[0]}; expected  ${a} based on input ${n.inputNames[0]}.`);for(let l=0;l<i.length;l++)k(i[l].shape[0]===a,()=>`Batch size mismatch: output ${n.outputNames[l]} has ${i[l].shape[0]}; expected  ${a} based on input ${n.inputNames[0]}.`);return{xs:r,ys:i}}function Sf(n,e,t){if(t instanceof rt)return[t];if(Array.isArray(t))return k(t.length===e.length,()=>`Received an array of ${t.length} Tensors, but expected ${e.length} to match the ${n} keys ${e}.`),t;{const s=[];for(const o of e){if(t[o]==null)throw new D(`The feature data generated by the dataset lacks the required ${n} key '${o}'.`);s.push(t[o])}return s}}function BE(n){if(n.length===3)throw new be("Validation with sample weights is not implemented yet.");return{xs:n[0],ys:n[1]}}async function zE(n,e,t){const s=t.batchesPerEpoch!=null;if(k(n.optimizer!=null,()=>"You must compile a model before training/testing. Use LayersModel.compile(modelCompileConfig)."),k(t!=null,()=>"For fitDataset(), the 2nd argument (config) is required, but it is not provided in this call."),k(t.epochs!=null&&t.epochs>0&&Number.isInteger(t.epochs),()=>`For fitDataset(), config.epochs is expected to be a positive integer, but got ${t.epochs}`),k(!s||t.batchesPerEpoch>0&&Number.isInteger(t.batchesPerEpoch),()=>`For fitDataset(), config.batchesPerEpoch is expected to be a positive integer if specified, but got ${t.batchesPerEpoch}`),k(t.validationSplit==null,()=>"`validationSplit` is not supported by `fitDataset()`. Use validationData instead."),n.isTraining)throw new Error("Cannot start training because another fit() call is ongoing.");n.isTraining=!0;try{const o=t.validationData!=null;let r,i;if(o)if(Nf(t.validationData))k(t.validationBatches==null||t.validationBatches>0&&Number.isInteger(t.validationBatches),()=>`For fitDataset() with dataset-based validation, config.validationBatches is expected not to be provided, or to be a positive integer, but got ${t.validationBatches}`);else{const g=BE(t.validationData);r=g.xs,i=g.ys}const a=n.makeTrainFunction(),l=n.getDedupedMetricsNames();let c;o?c=l.slice().concat(l.map(g=>"val_"+g)):c=l.slice();const u=pb(t.callbacks,t.yieldEvery),h=t.verbose==null?1:t.verbose,{callbackList:d,history:p}=fb(u,h,t.epochs,null,null,VE(e,t),null,o,c);d.setModel(n),n.history=p,await d.onTrainBegin(),n.stopTraining_=!1;let f=t.initialEpoch==null?0:t.initialEpoch,m=await e.iterator();for(;f<t.epochs;){const g={};await d.onEpochBegin(f);let x=0,b=0;for(s||(m=await e.iterator());!s||x<t.batchesPerEpoch;){const w=await m.next();if(s&&w.done){console.warn(`You provided \`batchesPerEpoch\` as ${t.batchesPerEpoch}, but your dataset iterator ran out of data after ${x} batches; interrupting training. Make sure that your dataset can generate at least \`batchesPerEpoch * epochs\` batches (in this case, ${t.batchesPerEpoch*t.epochs} batches). You may need to use the repeat() function when building your dataset.`);break}if(w.value!=null){const{xs:y,ys:C}=Ib(n,w.value),v={};v.batch=b,v.size=y[0].shape[0],await d.onBatchBegin(b,v);const N=[];if(t.classWeight!=null){const I=$b(t.classWeight,n.outputNames);for(let $=0;$<I.length;++$)N.push(await vb(C[$],null,I[$]))}const T=y.concat(C).concat(N),S=a(T);ve(T);for(let I=0;I<l.length;++I){const $=l[I],R=S[I];v[$]=R,Fn(R)}await d.onBatchEnd(b,v),db(v),b++,x++}if(s?x>=t.batchesPerEpoch:w.done){if(o){let y;Nf(t.validationData)?y=Ae(await n.evaluateDataset(t.validationData,{batches:t.validationBatches})):y=Ae(n.evaluate(r,i,{batchSize:t.validationBatchSize==null?PE:t.validationBatchSize,verbose:0}));for(let C=0;C<n.metricsNames.length;++C)g[`val_${n.metricsNames[C]}`]=y[C]}break}if(n.stopTraining_)break}if(await d.onEpochEnd(f,g),f++,n.stopTraining_)break}return await d.onTrainEnd(),await n.history.syncData(),n.history}finally{n.isTraining=!1}}function VE(n,e){let t=null;return e.batchesPerEpoch!=null?t=e.batchesPerEpoch:Number.isFinite(n.size)&&(t=n.size),t}function Nf(n){return typeof n.iterator=="function"}function WE(n){return typeof n.next=="function"}async function UE(n,e,t){t=t||{};const s=t.batches!=null,o=n.testFunction;let r=[];if(t.verbose>0)throw new be("Verbose mode is not implemented yet.");k(!s||t.batches>0&&Number.isInteger(t.batches),()=>`Test loop expects \`batches\` to be a positive integer, but received ${JSON.stringify(t.batches)}`);const i=WE(e)?e:await e.iterator();let a=0,l=0;for(;!s||l<t.batches;){const c=await i.next();if(r=V(()=>{if(c.value){const{xs:u,ys:h}=Ib(n,c.value),d=u.concat(h),p=V(()=>o(d));if(ve(d),l===0)for(let m=0;m<p.length;++m)r.push(Ee(0));const f=d[0].shape[0];for(let m=0;m<p.length;++m){const g=p[m],x=r[m];r[m]=V(()=>Q(r[m],A(f,g))),l>0&&ve(x)}ve(p),a+=f,++l}return r}),c.done){s&&console.warn(`Your dataset iterator ran out of data during evaluateDataset(). Interrupting evalution. Make sure that your dataset can generate at least \`batches\` batches (in this case, ${t.batches} batches). You may need to use the repeat() function when building your dataset.`);break}}for(let c=0;c<r.length;++c){const u=r[c];r[c]=he(r[c],a),ve(u)}return Lt(r)}function Mc(n){k(n>0&&Number.isInteger(n),()=>`batchSize is required to be a positive integer, but got ${n}`)}function rr(n,e,t){return n==null?[null]:Array.isArray(n)?n.map(s=>js(s,e,t-e)):js(n,e,t-e)}function vu(n,e){return V(()=>n==null?null:Array.isArray(n)?n.map(t=>vu(t,e)):Zx(n,e.dtype==="int32"?e:oe(e,"int32")))}function Pc(n,e){const t=[];let s=0,o=null;for(;s<n;)o=s+e,o>=n&&(o=n),t.push([s,o]),s=o;return t}function kb(n){const e=[];n instanceof rt&&(n=[n]);for(let t=0;t<n.length;++t){const s=n[t];if(s.rank===1)e.push(Mi(s,1));else{if(s.rank===0)throw new Error("Expected tensor to be at least 1D, but received a 0D tensor (scalar).");e.push(s)}}return e}function pn(n,e){if(n==null)return;const t=[];if(e instanceof rt)t.push(e.id);else if(Array.isArray(e))e.forEach(o=>t.push(o.id));else if(e!=null)for(const o in e){const r=e[o];t.push(r.id)}const s=[];if(n instanceof rt)t.indexOf(n.id)===-1&&s.push(n);else if(Array.isArray(n))n.forEach(o=>{t.indexOf(o.id)===-1&&s.push(o)});else if(n!=null)for(const o in n){const r=n[o];t.indexOf(r.id)===-1&&s.push(r)}s.forEach(o=>{o.isDisposed||o.dispose()})}function GE(n){return n instanceof rt}function Iu(n){return Array.isArray(n)}function Tf(n){return!GE(n)&&!Iu(n)}function Ef(n,e,t,s=!0,o=""){if(e==null||e.length===0){if(n!=null){let i=!1;if(Iu(n)&&n.length>0)i=!0;else if(Tf(n)){for(const a in n)if(n.hasOwnProperty(a)){i=!0;break}}else i=!0;if(i)throw new D(`Error when checking model ${o} expected no data, but got ${n}`)}return[]}if(n==null)return e.map(i=>null);let r;if(Tf(n)){n=n,r=[];for(const i of e){if(n[i]==null)throw new D(`No data provided for "${i}". Need data for each key in: ${e}`);r.push(n[i])}}else if(Iu(n)){if(n=n,n.length!==e.length)throw new D(`Error when checking model ${o}: the Array of Tensors that you are passing to your model is not the size the model expected. Expected to see ${e.length} Tensor(s), but instead got the following list of Tensor(s): ${n}`);r=n}else{if(n=n,e.length>1)throw new D(`The model ${o} expects ${e.length} Tensor(s), but only received one Tensor. Found: Tensor with shape ${n.shape}`);r=[n]}if(r=kb(r),t!=null)for(let i=0;i<e.length;++i){if(t[i]==null)continue;const a=r[i];if(a.shape.length!==t[i].length)throw new D(`Error when checking ${o}: expected ${e[i]} to have ${t[i].length} dimension(s). but got array with shape ${a.shape}`);for(let l=0;l<t[i].length;++l){if(l===0&&!s)continue;const c=a.shape[l],u=t[i][l];if(u!=null&&u>=0&&c!==u)throw new D(`${o} expected a batch of elements where each example has shape [${t[i].slice(1,t[i].length)}] (i.e.,tensor shape [*,${t[i].slice(1,t[i].length)}]) but the ${o} received an input with ${a.shape[0]} examples, each with shape [${a.shape.slice(1,a.shape.length)}] (tensor shape [${a.shape}])`)}}return r}function HE(n,e,t){const s=fs(n.map(r=>r.shape[0]));s.sort();const o=fs(e.map(r=>r.shape[0]));if(o.sort(),s.length>1)throw new D(`All input Tensors (x) should have the same number of samples. Got array shapes: ${JSON.stringify(n.map(r=>r.shape))}`);if(o.length>1)throw new D(`All target Tensors (y) should have the same number of samples. Got array shapes: ${JSON.stringify(e.map(r=>r.shape))}`);if(s.length>0&&o.length>0&&!Re(s,o))throw new D(`Input Tensors should have the same number of samples as target Tensors. Found ${s[0]} input sample(s) and ${o[0]} target sample(s).`)}function jE(n,e,t){const s=[dc,pc,vr];for(let o=0;o<n.length;++o){const r=n[o],i=e[o],a=t[o];if(i!=null){if(i===vr&&r.shape[r.shape.length-1]===1)throw new D(`You are passing a target array of shape ${r.shape} while using a loss 'categorical_crossentropy'. 'categorical_crossentropy'expects targets to be binary matrices (1s and 0s) of shape [samples, classes].`);if(s.indexOf(i)!==-1){const l=r.shape.slice(1),c=a.slice(1);for(let u=0;u<l.length;++u){const h=l[u],d=c[u];if(d!=null&&h!==d)throw new D(`A target Tensor with shape ${r.shape} was passed for an output of shape ${a}, while using a loss function that expects targets to have the same shape as the output.`)}}}}}function Rf(n,e,t,s=!0,o=""){let r;if(Array.isArray(n)){if(n.length!==e.length)throw new D(`Error when checking model ${o}: the Array of Tensors that you are passing to your model is not the size the the model expected. Expected to see ${e.length} Tensor(s), but instead got ${n.length} Tensors(s).`);r=n}else{if(e.length>1)throw new D(`The model expects ${e.length} ${o} Tensors, but only received one Tensor. Found: array with shape ${JSON.stringify(n.shape)}.`);r=[n]}if(t!=null)for(let i=0;i<e.length;++i){if(t[i]==null)continue;const a=r[i];if(a.shape.length!==t[i].length)throw new D(`Error when checking ${o}: expected ${e[i]} to have ${t[i].length} dimension(s), but got array with shape ${JSON.stringify(a.shape)}`);for(let l=0;l<t[i].length;++l){if(l===0&&!s)continue;const c=a.shape[l],u=t[i][l];if(u!=null&&u!==c)throw new D(`Error when checking ${o}: expected ${e[i]} to have shape ${JSON.stringify(t[i])} but got array with shape ${JSON.stringify(a.shape)}.`)}}}function qE(n,e){if(n==null||Array.isArray(n)&&n.length===0)return e.map(s=>[]);let t;if(typeof n=="string"||typeof n=="function")t=[n];else if(Array.isArray(n)||typeof n=="object")t=n;else throw new TypeError(`Type of metrics argument not understood. Expected an string,function, Array, or Object, found: ${n}`);if(Array.isArray(t))return e.map(s=>t);{const s=[];for(const o of e){let r=t.hasOwnProperty(o)?t[o]:[];Array.isArray(r)||(r=[r]),s.push(r)}return s}}const KE="layers-model";class qs extends fn{constructor(e){super(e),this.isTraining=!1}summary(e,t,s=console.log){if(!this.built)throw new D("This model has never been called, thus its weights have not been created yet. So no summary can be displayed. Build the model first (e.g., by calling it on some test data).");RE(this,e,t,s)}compile(e){if(e.loss==null&&(e.loss=[]),this.loss=e.loss,typeof e.optimizer=="string")this.optimizer_=EE(e.optimizer),this.isOptimizerOwned=!0;else{if(!(e.optimizer instanceof Es))throw new D("User-defined optimizer must be an instance of tf.Optimizer.");this.optimizer_=e.optimizer,this.isOptimizerOwned=!1}let t=[];if(!Array.isArray(e.loss)&&typeof e.loss!="string"&&typeof e.loss!="function"){e.loss=e.loss;for(const i in e.loss)if(this.outputNames.indexOf(i)===-1)throw new D(`Unknown entry in loss dictionary: "${i}". Only expected the following keys: ${this.outputNames}`);for(const i of this.outputNames)e.loss[i]==null&&console.warn(`Output "${i}" is missing from loss dictionary. We assume this was done on purpose, and we will not be expecting data to be passed to ${i} during training`),t.push(Lc(e.loss[i]))}else if(Array.isArray(e.loss)){if(e.loss.length!==this.outputs.length)throw new D(`When passing an Array as loss, it should have one entry per model output. The model has ${this.outputs.length} output(s), but you passed loss=${e.loss}.`);t=e.loss.map(a=>Lc(a))}else{const i=Lc(e.loss);this.outputs.forEach(a=>{t.push(i)})}this.lossFunctions=t,this.feedOutputNames=[],this.feedOutputShapes=[],this.feedLossFns=[];for(let i=0;i<this.outputs.length;++i){const a=this.internalOutputShapes[i],l=this.outputNames[i];this.feedOutputNames.push(l),this.feedOutputShapes.push(a),this.feedLossFns.push(this.lossFunctions[i])}const s=[];this.metrics=e.metrics,this.metricsNames=["loss"],this.metricsTensors=[],Hs("loss",()=>{for(let i=0;i<this.outputs.length;++i){if(s.indexOf(i)!==-1)continue;const a=this.lossFunctions[i];this.outputs.length>1&&(this.metricsTensors.push([a,i]),this.metricsNames.push(this.outputNames[i]+"_loss"))}});const o=qE(e.metrics,this.outputNames),r=(i,a,l)=>{this.outputNames.length>1&&(a=this.outputNames[i]+"_"+a),this.metricsNames.push(a),this.metricsTensors.push([l,i])};Hs("metric",()=>{for(let i=0;i<this.outputs.length;++i){if(s.indexOf(i)!==-1)continue;const a=o[i];(c=>{let h,d,p;for(const f of c){if(typeof f=="string"&&["accuracy","acc","crossentropy","ce"].indexOf(f)!==-1){const g=this.internalOutputShapes[i];g[g.length-1]===1||this.lossFunctions[i]===pc?["accuracy","acc"].indexOf(f)!==-1?d=gb:["crossentropy","ce"].indexOf(f)!==-1&&(d=yE):this.lossFunctions[i]===Ba?["accuracy","acc"].indexOf(f)!==-1?d=wE:["crossentropy","ce"].indexOf(f)!==-1&&(d=yb):["accuracy","acc"].indexOf(f)!==-1?d=xb:["crossentropy","ce"].indexOf(f)!==-1&&(d=bb);let x;["accuracy","acc"].indexOf(f)!==-1?x="acc":["crossentropy","ce"].indexOf(f)!==-1&&(x="ce"),p=d,h=""+x}else p=TE(f),h=""+na(f);let m;Hs(h,()=>{m=p}),r(i,h,m)}})(a)}}),this.collectedTrainableWeights=this.trainableWeights}checkTrainableWeightsConsistency(){this.collectedTrainableWeights!=null&&this.trainableWeights.length!==this.collectedTrainableWeights.length&&console.warn("Discrepancy between trainableweights and collected trainable weights. Did you set `model.trainable` without calling `model.compile()` afterwards?")}evaluate(e,t,s={}){const o=s.batchSize==null?32:s.batchSize;Mc(o);const i=this.standardizeUserDataXY(e,t,!0,o);try{const a=i[0].concat(i[1]);this.makeTestFunction();const l=this.testFunction,c=this.testLoop(l,a,o,s.verbose,s.steps);return Lt(c)}finally{pn(i[0],e),pn(i[1],t)}}async evaluateDataset(e,t){return this.makeTestFunction(),UE(this,e,t)}checkNumSamples(e,t,s,o="steps"){let r;if(s!=null){if(r=null,t!=null)throw new D(`If ${o} is set, batchSize must be null or undefined.Got batchSize = ${t}`)}else if(e!=null)Array.isArray(e)?r=e[0].shape[0]:r=e.shape[0];else throw new D(`Either the input data should have a defined shape, or ${o} shoud be specified.`);return r}execute(e,t){if(Array.isArray(t)&&t.length===0)throw new D("`outputs` is an empty Array, which is not allowed.");const s=Array.isArray(t),o=s?t:[t],r=this.retrieveSymbolicTensors(o),i=new us;if(e instanceof rt&&(e=[e]),Array.isArray(e)){if(e.length!==this.inputs.length)throw new D(`The number of inputs provided (${e.length}) does not match the number of inputs of this model (${this.inputs.length}).`);for(let l=0;l<this.inputs.length;++l)i.add(this.inputs[l],e[l])}else for(const l of this.inputs){const c=e[l.name];if(c==null)throw new D(`No value is provided for the model's input ${l.name}`);i.add(l,c)}const a=cr(r,i);return s?a:a[0]}retrieveSymbolicTensors(e){const t=oo(null,e.length);let s=e.length;for(const o of this.layers){const r=Array.isArray(o.output)?o.output:[o.output],i=r.map(a=>a.name);for(let a=0;a<e.length;++a){const l=i.indexOf(e[a]);if(l!==-1&&(t[a]=r[l],s--),s===0)break}if(s===0)break}if(s>0){const o=[];throw t.forEach((r,i)=>{r==null&&o.push(e[i])}),new D(`Cannot find SymbolicTensors for output name(s): ${JSON.stringify(o)}`)}return t}predictLoop(e,t=32,s=!1){return V(()=>{const o=this.checkNumSamples(e);if(s)throw new be("Verbose predictLoop() is not implemented yet.");const r=Pc(o,t),i=this.outputs.map(a=>[]);for(let a=0;a<r.length;++a)V(()=>{const c=r[a][0],u=r[a][1],h=rr(e,c,u),d=[];if(Array.isArray(h))for(let f=0;f<h.length;++f)d.push({key:this.inputs[f],value:h[f]});else d.push({key:this.inputs[0],value:h});const p=new us(d);return cr(this.outputs,p)}).forEach((c,u)=>i[u].push(c));return Lt(i.map(a=>Mt(a,0)))})}predict(e,t={}){const s=kb(e);Rf(s,this.inputNames,this.feedInputShapes,!1);try{const o=t.batchSize==null?32:t.batchSize;return Mc(o),this.predictLoop(s,o)}finally{pn(s,e)}}predictOnBatch(e){Rf(e,this.inputNames,this.feedInputShapes,!0);const t=(Array.isArray(e)?e[0]:e).shape[0];return this.predictLoop(e,t)}standardizeUserDataXY(e,t,s=!0,o){if(this.optimizer_==null)throw new on("You must compile a model before training/testing. Use LayersModel.compile(modelCompileArgs).");const r=[];for(let i=0;i<this.feedOutputShapes.length;++i){const a=this.feedOutputShapes[i];this.feedLossFns[i]===Ba?r.push(a.slice(0,a.length-1).concat([1])):r.push(a)}if(e=Ef(e,this.feedInputNames,this.feedInputShapes,!1,"input"),t=Ef(t,this.feedOutputNames,r,!1,"target"),HE(e,t),jE(t,this.feedLossFns,this.feedOutputShapes),this.stateful&&o!=null&&o>0&&e[0].shape[0]%o!==0)throw new D(`In a stateful network, you should only pass inputs with a number of samples that is divisible by the batch size ${o}. Found: ${e[0].shape[0]} sample(s).`);return[e,t]}async standardizeUserData(e,t,s,o,r=!0,i){const[a,l]=this.standardizeUserDataXY(e,t,r,i);if(s!=null)throw new Error("sample weight is not supported yet.");let c=null;if(o!=null){const u=$b(o,this.outputNames);c=[];for(let h=0;h<u.length;++h)c.push(await vb(l[h],null,u[h]))}return[a,l,c]}testLoop(e,t,s,o=0,r){return V(()=>{const i=this.checkNumSamples(t,s,r,"steps"),a=[];if(o>0)throw new be("Verbose mode is not implemented yet.");if(r!=null)throw new be("steps mode in testLoop() is not implemented yet");{const l=Pc(i,s),c=Ut(Cn(0,i));for(let u=0;u<l.length;++u){const h=l[u][0],d=l[u][1],p=js(c,h,d-h),f=vu(t,p),m=e(f);if(u===0)for(let g=0;g<m.length;++g)a.push(Ee(0));for(let g=0;g<m.length;++g){const x=m[g];a[g]=Q(a[g],A(d-h,x))}}for(let u=0;u<a.length;++u)a[u]=he(a[u],i)}return a})}getDedupedMetricsNames(){const e=this.metricsNames,t=[];for(let s=0;s<e.length;++s){const o=e[s];let r=o;if(ff(e,o)>1){const i=ff(e.slice(0,s),o);r+=`_${i}`}t.push(r)}return t}makeTrainFunction(){return e=>{const t=[],s=e.slice(0,this.inputs.length),o=e.slice(this.inputs.length,this.inputs.length+this.outputs.length),r=e.slice(this.inputs.length+this.outputs.length,this.inputs.length+this.outputs.length*2),i=[],a=()=>{const h=[];for(let m=0;m<this.inputs.length;++m)h.push({key:this.inputs[m],value:s[m]});const d=new us(h),p=cr(this.outputs,d,{training:!0});let f;for(let m=0;m<this.lossFunctions.length;++m){const g=this.lossFunctions[m];let x=g(o[m],p[m]);r[m]!=null&&(x=ME(x,r[m]));const b=nt(x);t.push(b),m===0?f=x:f=Q(f,x)}for(let m=0;m<this.metricsTensors.length;++m){let g;if(this.outputs.length>1&&m<this.outputs.length)g=t[m];else{const x=this.metricsTensors[m][0],b=this.metricsTensors[m][1];g=nt(x(o[b],p[b]))}Fn(g),i.push(g)}return f=nt(f),this.calculateLosses().forEach(m=>{f=Q(f,m)}),f},l=this.collectedTrainableWeights.map(h=>h.read());return[this.optimizer_.minimize(a,!0,l)].concat(i)}}makeTestFunction(){this.testFunction=e=>V(()=>{const t=[];let s;const o=e.slice(0,this.inputs.length),r=e.slice(this.inputs.length,this.inputs.length+this.outputs.length),i=[];for(let c=0;c<this.inputs.length;++c)i.push({key:this.inputs[c],value:o[c]});const a=new us(i),l=cr(this.outputs,a);for(let c=0;c<this.lossFunctions.length;++c){const u=this.lossFunctions[c],h=nt(u(r[c],l[c]));c===0?s=h:s=Q(s,h),t.push(s)}for(let c=0;c<this.metricsTensors.length;++c){const u=this.metricsTensors[c][0],h=this.metricsTensors[c][1],d=nt(u(r[h],l[h]));t.push(d)}return t})}async fit(e,t,s={}){if(this.isTraining)throw new Error("Cannot start training because another fit() call is ongoing.");this.isTraining=!0;let o,r,i,a,l,c,u,h,d;try{const p=s.batchSize==null?32:s.batchSize;Mc(p);const m=await this.standardizeUserData(e,t,s.sampleWeight,s.classWeight,!1,p);o=m[0],r=m[1],d=m[2];let g=!1,x;if(s.validationData!=null&&s.validationData.length>0){if(g=!0,s.validationData.length===2)l=s.validationData[0],c=s.validationData[1];else throw s.validationData.length===3?new be("validationData including sample weights is not supported yet."):new D(`When passing validation data, it must contain 2 (valX, valY) or 3 (valX, valY, valSampleWeight) items; ${s.validationData} is invalid.`);const I=await this.standardizeUserData(l,c,null,null,!0,p);u=I[0],h=I[1],x=u.concat(h)}else if(s.validationSplit!=null&&s.validationSplit>0&&s.validationSplit<1){g=!0;const S=Math.floor(o[0].shape[0]*(1-s.validationSplit)),I=o[0].shape[0];u=rr(o,S,I),i=o,o=rr(o,0,S),h=rr(r,S,I),a=r,r=rr(r,0,S),x=u.concat(h)}else s.validationSteps!=null&&(g=!0);const b=o.concat(r).concat(d);this.checkTrainableWeightsConsistency();const w=this.makeTrainFunction(),y=this.getDedupedMetricsNames();let C,v;g?(this.makeTestFunction(),C=this.testFunction,v=y.slice().concat(y.map(S=>"val_"+S))):(C=null,x=[],v=y.slice());const N=pb(s.callbacks,s.yieldEvery);return await this.fitLoop(w,b,y,p,s.epochs,s.verbose,N,C,x,s.shuffle,v,s.initialEpoch,null,null)}finally{this.isTraining=!1,pn(o,e),pn(r,t),pn(i,e),pn(a,t),pn(u,l),pn(h,c),d!=null&&ve(d)}}async fitLoop(e,t,s,o,r,i,a,l,c,u,h,d,p,f){o==null&&(o=32),r==null&&(r=1),u==null&&(u=!0),d==null&&(d=0);let m=!1;if(l!=null&&c!=null&&(m=!0),f!=null&&(m=!0,p==null))throw new D("Can only use `validationSteps` when doing step-wise training, i.e., `stepsPerEpoch` must be set.");const g=this.checkNumSamples(t,o,p,"steps_per_epoch");let x;g!=null&&(x=Cn(0,g)),i==null&&(i=1);const{callbackList:b,history:w}=fb(a,i,r,d,g,p,o,m,h);b.setModel(this),this.history=w,await b.onTrainBegin(),this.stopTraining_=!1;for(let y=d;y<r;++y){await b.onEpochBegin(y);const C={};if(p!=null)throw new be("stepsPerEpoch mode is not implemented yet.");{if(u==="batch")throw new be("batch shuffling is not implemneted yet");u&&Sw(x);const v=Ut(x),N=Pc(g,o);for(let T=0;T<N.length;++T){const S={};if(await b.onBatchBegin(T,S),V(()=>{const I=N[T][0],$=N[T][1],R=js(v,I,$-I);S.batch=T,S.size=$-I;const O=vu(t,R),P=e(O);for(let M=0;M<s.length;++M){const z=s[M],H=P[M];S[z]=H,Fn(H)}if(T===N.length-1&&m){const M=this.testLoop(l,c,o);for(let z=0;z<s.length;++z){const H=s[z],U=M[z];Fn(U),C["val_"+H]=U}}}),await b.onBatchEnd(T,S),db(S),this.stopTraining_)break}v.dispose()}if(await b.onEpochEnd(y,C),this.stopTraining_)break}return await b.onTrainEnd(),await this.history.syncData(),this.history}async fitDataset(e,t){return zE(this,e,t)}async trainOnBatch(e,t){const s=await this.standardizeUserData(e,t),o=s[0],r=s[1],a=this.makeTrainFunction()(o.concat(r)),l=[];for(const c of a){const u=await c.data();l.push(u[0])}return ve(a),pn(s[0],e),pn(s[1],t),Lt(l)}getNamedWeights(e){const t=[],s=e!=null&&e.trainableOnly,o=s?this.trainableWeights:this.weights,r=this.getWeights(s);for(let i=0;i<o.length;++i)s&&!o[i].trainable||t.push({name:o[i].originalName,tensor:r[i]});return t}set stopTraining(e){this.stopTraining_=e}get stopTraining(){return this.stopTraining_}get optimizer(){return this.optimizer_}set optimizer(e){this.optimizer_!==e&&(this.optimizer_=e,this.isOptimizerOwned=!1)}dispose(){const e=super.dispose();if(e.refCountAfterDispose===0&&this.optimizer!=null&&this.isOptimizerOwned){const t=Mp().numTensors;this.optimizer_.dispose(),e.numDisposedVariables+=t-Mp().numTensors}return e}getLossIdentifiers(){let e;if(typeof this.loss=="string")e=Hn(this.loss);else if(Array.isArray(this.loss)){for(const t of this.loss)if(typeof t!="string")throw new Error("Serialization of non-string loss is not supported.");e=this.loss.map(t=>Hn(t))}else{const t=Object.keys(this.loss);e={};const s=this.loss;for(const o of t)if(typeof s[o]=="string")e[o]=Hn(s[o]);else throw new Error("Serialization of non-string loss is not supported.")}return e}getMetricIdentifiers(){if(typeof this.metrics=="string"||typeof this.metrics=="function")return[Hn(na(this.metrics))];if(Array.isArray(this.metrics))return this.metrics.map(e=>Hn(na(e)));{const e={};for(const t in this.metrics)e[t]=Hn(na(this.metrics[t]));return e}}getTrainingConfig(){return{loss:this.getLossIdentifiers(),metrics:this.getMetricIdentifiers(),optimizer_config:{class_name:this.optimizer.getClassName(),config:this.optimizer.getConfig()}}}loadTrainingConfig(e){if(e.weighted_metrics!=null)throw new Error("Loading weight_metrics is not supported yet.");if(e.loss_weights!=null)throw new Error("Loading loss_weights is not supported yet.");if(e.sample_weight_mode!=null)throw new Error("Loading sample_weight_mode is not supported yet.");const t=Cu(e.optimizer_config),s=Kn(t);let o;if(typeof e.loss=="string")o=Bs(e.loss);else if(Array.isArray(e.loss))o=e.loss.map(i=>Bs(i));else if(e.loss!=null){o={};for(const i in e.loss)o[i]=Bs(e.loss[i])}let r;if(Array.isArray(e.metrics))r=e.metrics.map(i=>Bs(i));else if(e.metrics!=null){r={};for(const i in e.metrics)r[i]=Bs(e.metrics[i])}this.compile({loss:o,metrics:r,optimizer:s})}async save(e,t){if(typeof e=="string"){const c=$C(e);if(c.length===0)throw new D(`Cannot find any save handlers for URL '${e}'`);if(c.length>1)throw new D(`Found more than one (${c.length}) save handlers for URL '${e}'`);e=c[0]}if(e.save==null)throw new D("LayersModel.save() cannot proceed because the IOHandler provided does not have the `save` attribute defined.");const s=await Bp(this.getNamedWeights(t)),a={modelTopology:this.toJSON(null,!1),format:KE,generatedBy:`TensorFlow.js tfjs-layers v${Cb}`,convertedBy:null};if((t==null?!1:t.includeOptimizer)&&this.optimizer!=null){a.trainingConfig=this.getTrainingConfig();const c="optimizer",{data:u,specs:h}=await Bp(await this.optimizer.getWeights(),c);s.specs.push(...h),s.data=yC([s.data,u])}return this.userDefinedMetadata!=null&&(kf(this.userDefinedMetadata,this.name,!0),a.userDefinedMetadata=this.userDefinedMetadata),a.weightData=s.data,a.weightSpecs=s.specs,e.save(a)}setUserDefinedMetadata(e){kf(e,this.name),this.userDefinedMetadata=e}getUserDefinedMetadata(){return this.userDefinedMetadata}}qs.className="Model";Y(qs);class Sb extends qs{}Sb.className="Functional";Y(Sb);class Ir extends qs{constructor(e){if(super({inputs:[],outputs:[]}),e=e||{},this.trainable=!0,this.built=!1,this.name=e.name!=null?e.name:cc("sequential_"),e.layers!=null)for(const t of e.layers)this.add(t)}checkShape(e){if(e.inboundNodes[0].outputTensors[0].shape.some(s=>s<0))throw new D(`Negative dimension size caused by adding layer ${e.name} with input shape [${e.inboundNodes[0].inputTensors[0].shape}]`)}add(e){const t=e instanceof Ir||e instanceof qs;let s;if(t){if(s=e,s.outputs.length!==1)throw new D("All layers in a Sequential model should have a single output tensor. For multi-output layers, use the functional API.");if(s.inputs.length!==1)throw new D("All layers in a Sequential model should have a single input tensor. For multi-input layers, use the functional API.")}if(this.outputs.length===0){if(e.inboundNodes.length===0){if(e.batchInputShape==null)throw new D("The first layer in a Sequential model must get an `inputShape` or `batchInputShape` argument.");const o=ab({batchShape:e.batchInputShape,dtype:e.dtype,name:e.name+"_input"});e.apply(o)}if(t)this.outputs=s.outputs,this.inputs=s.inputs;else{if(e.inboundNodes.length!==1)throw new D(`A layer added to a Sequential model must not already be connected somewhere else. LayersModel received layer ${e.name} which has ${e.inboundNodes.length} pre-existing inbound connections.`);if(e.inboundNodes[0].outputTensors.length!==1)throw new D("All layers in a Sequential model should have a single output tensor. For multi-output layers, use the functional API.");this.checkShape(e),this.outputs=[e.inboundNodes[0].outputTensors[0]],this.inputs=ib(this.outputs[0])}this.inboundNodes=[],new hc({outboundLayer:this,inboundLayers:[],nodeIndices:[],tensorIndices:[],inputTensors:this.inputs,outputTensors:this.outputs,inputMasks:oo(null,this.inputs.length),outputMasks:[null],inputShapes:this.inputs.map(o=>o.shape),outputShapes:this.outputs[0].shape})}else{const o=e.apply(this.outputs[0]);if(Array.isArray(o))throw new TypeError("All layers in a Sequential model should have a single output tensor. For multi-output layers, use the functional API.");this.checkShape(e),this.outputs=[o],this.inboundNodes[0].outputTensors=this.outputs,this.inboundNodes[0].outputShapes=[this.outputs[0].shape]}this.layers.push(e),this.built=!1}pop(){if(this.layers.length===0)throw new TypeError("There are no layers in the model.");if(this.layers.pop(),this.layers.length===0)this.outputs=[],this.inboundNodes=[],this.outboundNodes=[];else{const e=this.layers.length-1;this.layers[e].outboundNodes=[],this.outputs=[this.layers[e].output],this.inboundNodes[0].outputTensors=this.outputs,this.inboundNodes[0].outputShapes=[this.outputs[0].shape]}}call(e,t){return this.model==null&&this.build(),this.model.call(e,t)}build(e){if(Ne(e),this.inputs.length===0||this.outputs.length===0)throw new TypeError("Sequential model cannot be built: model is empty. Add some layers first.");this.model=new qs({inputs:this.inputs,outputs:this.outputs[0],name:this.name+"_model"}),this.model.trainable=this.trainable,this.supportsMasking=this.model.supportsMasking,this.inputLayers=this.model.inputLayers,this.inputLayersNodeIndices=this.model.inputLayersNodeIndices,this.inputLayersTensorIndices=this.model.inputLayersTensorIndices,this.outputLayers=this.model.outputLayers,this.outputLayersNodeIndices=this.model.outputLayersNodeIndices,this.outputLayersTensorIndices=this.model.outputLayersTensorIndices,this.nodesByDepth=this.model.nodesByDepth,this.containerNodes=this.model.containerNodes,this.outputNames=this.model.outputNames,this.inputNames=this.model.inputNames,this.built=!0}countParams(){return this.built||this.build(),super.countParams()}summary(e,t,s=console.log){this.built||this.build(),super.summary(e,t,s)}setWeights(e){this.model==null&&this.build(),this.model.setWeights(e)}evaluate(e,t,s={}){if(!this.built)throw new on("The model needs to be compiled before being used.");return this.model.evaluate(e,t,s)}async evaluateDataset(e,t){if(!this.built)throw new on("The model needs to be compiled before being used.");return this.model.evaluateDataset(e,t)}predict(e,t={}){return this.model==null&&this.build(),this.model.predict(e,t)}predictOnBatch(e){return this.model==null&&this.build(),this.model.predictOnBatch(e)}compile(e){this.build(),this.model.compile(e),this.optimizer_=this.model.optimizer,this.isOptimizerOwned=this.model.isOptimizerOwned,this.loss=this.model.loss,this.metrics=this.model.metrics,this.metricsTensors=this.model.metricsTensors,this.metricsNames=this.model.metricsNames}get optimizer(){return this.model==null?void 0:this.model.optimizer}set optimizer(e){this.model.optimizer=e}async fit(e,t,s={}){if(!this.built)throw new on("The model needs to be compiled before being used.");return this.model.fit(e,t,s)}async fitDataset(e,t){if(!this.built)throw new on("The model needs to be compiled before being used.");return this.model.fitDataset(e,t)}async trainOnBatch(e,t){return this.model.trainOnBatch(e,t)}static fromConfig(e,t,s={},o=!1){let r,i={};if(t instanceof Array){if(t[0].className==null||t[0].className==="Merge")throw new D("Legacy serialization format not supported yet.");r=t}else k(t.layers!=null,()=>"When the config data for a Sequential model is not an Array, it must be an Object that contains the 'layers' field."),r=t.layers,delete t.layers,i=t;const a=new e(i);if(!(a instanceof Ir))throw new be(`Sequential.fromConfig called on non-Sequential input: ${a}`);for(const l of r){const u=Kn(l,void 0,o);o&&u.setFastWeightInitDuringBuild(!0),a.add(u)}return a}set stopTraining(e){if(this.model==null)throw new D("Cannot set the stopTraining property of a sequential model before it is compiled.");this.model.stopTraining=e}get stopTraining(){if(this.model==null)throw new D("Cannot get the stopTraining property of a sequential model before it is compiled.");return this.model.stopTraining}getConfig(){const e=[];for(const t of this.layers){const s={};s.className=t.getClassName(),s.config=t.getConfig(),e.push(s)}return{name:this.name,layers:e}}}Ir.className="Sequential";Y(Ir);function Nb(n){return new qs(n)}function Tb(n){return ab(n)}let St=class extends jo{getConfig(){return{}}};class Eb extends St{apply(e,t=1){return _T(e,t)}}Eb.className="elu";Y(Eb);class Rb extends St{apply(e){return Kg(e)}}Rb.className="selu";Y(Rb);class Db extends St{apply(e){return uo(e)}}Db.className="relu";Y(Db);class Ab extends St{apply(e){return V(()=>wr(6,uo(e)))}}Ab.className="relu6";Y(Ab);class Fb extends St{apply(e){return e}}Fb.className="linear";Y(Fb);class Ob extends St{apply(e){return Uo(e)}}Ob.className="sigmoid";Y(Ob);class _b extends St{apply(e){return MT(e)}}_b.className="hardSigmoid";Y(_b);class Lb extends St{apply(e){return Ei(e)}}Lb.className="softplus";Y(Lb);class Mb extends St{apply(e){return LT(e)}}Mb.className="softsign";Y(Mb);class Pb extends St{apply(e){return ec(e)}}Pb.className="tanh";Y(Pb);let Ud=class extends St{apply(e,t=-1){return Yh(e,t)}};Ud.className="softmax";Y(Ud);class Bb extends St{apply(e,t=-1){return zg(e,t)}}Bb.className="logSoftmax";Y(Bb);class zb extends St{apply(e){return V(()=>V(()=>{const t=Math.sqrt(2),s=A(.5,Q(1,_g(he(e,t))));return A(e,s)}))}}zb.className="gelu";Y(zb);class Vb extends St{apply(e){return V(()=>A(.5,A(e,Q(1,ec(A(It(he(2,Math.PI)),Q(e,A(.044715,eo(e,3)))))))))}}Vb.className="gelu_new";Y(Vb);class Wb extends St{apply(e){return V(()=>A(e,ec(Ei(e))))}}Wb.className="mish";Y(Wb);class Ub extends St{apply(e,t=1){return V(()=>A(Uo(A(e,t)),e))}}Ub.className="swish";Y(Ub);function bs(n){return n.getClassName()}function Bc(n,e={}){return Li(n,sn.getMap().classNameMap,e,"activation")}function ys(n){if(n==null){const e={};return e.className="linear",e.config={},Bc(e)}if(typeof n=="string"){const e={};return e.className=n,e.config={},Bc(e)}else return n instanceof St?n:Bc(n)}function XE(n){if(n!=null&&typeof n!="object")throw new Error(`Argument to L1L2 regularizer's constructor is expected to be an object, but received: ${n}`)}class Gb extends jo{}class Hb extends Gb{constructor(e){super(),XE(e),this.l1=e==null||e.l1==null?.01:e.l1,this.l2=e==null||e.l2==null?.01:e.l2,this.hasL1=this.l1!==0,this.hasL2=this.l2!==0}apply(e){return V(()=>{let t=st([1]);return this.hasL1&&(t=Q(t,ue(A(this.l1,Tt(e))))),this.hasL2&&(t=Q(t,ue(A(this.l2,Pi(e))))),_(t,[])})}getConfig(){return{l1:this.l1,l2:this.l2}}static fromConfig(e,t){return new e({l1:t.l1,l2:t.l2})}}Hb.className="L1L2";Y(Hb);const Df={l1l2:"L1L2"};function Le(n){return Ed(n)}function Af(n,e={}){return Li(n,sn.getMap().classNameMap,e,"regularizer")}function He(n){if(n==null)return null;if(typeof n=="string"){const t={className:n in Df?Df[n]:n,config:{}};return Af(t)}else return n instanceof Gb?n:Af(n)}class jb extends $e{constructor(e){super(e??{}),this.supportsMasking=!0,e!=null&&(this.maxValue=e.maxValue)}call(e,t){e=me(e);let s=uo(e);return this.maxValue!=null&&(s=Zt(s,0,this.maxValue)),s}computeOutputShape(e){return e}getConfig(){const e={maxValue:this.maxValue},t=super.getConfig();return Object.assign(e,t),e}}jb.className="ReLU";Y(jb);class qb extends $e{constructor(e){super(e??{}),this.DEFAULT_ALPHA=.3,e==null&&(e={}),this.alpha=e.alpha==null?this.DEFAULT_ALPHA:e.alpha}call(e,t){const s=me(e);return zh(s,this.alpha)}computeOutputShape(e){return e}getConfig(){const e={alpha:this.alpha},t=super.getConfig();return Object.assign(e,t),e}}qb.className="LeakyReLU";Y(qb);class Kb extends $e{constructor(e){if(super(e??{}),this.DEFAULT_ALPHA_INITIALIZER="zeros",e==null&&(e={}),this.supportsMasking=!0,this.alphaInitializer=Ge(e.alphaInitializer||this.DEFAULT_ALPHA_INITIALIZER),this.alphaRegularizer=He(e.alphaRegularizer),this.alphaConstraint=ct(e.alphaConstraint),e.sharedAxes==null)this.sharedAxes=null;else if(Array.isArray(e.sharedAxes))this.sharedAxes=e.sharedAxes;else if(typeof e.sharedAxes=="number")this.sharedAxes=[e.sharedAxes];else throw new D(`Expected sharedAxes to be a number or an array of numbers, but got ${e.sharedAxes}`)}build(e){e=Ne(e);const t=e.slice(1);if(this.sharedAxes!=null)for(const o of this.sharedAxes)t[o-1]=1;this.alpha=this.addWeight("alpha",t,"float32",this.alphaInitializer,this.alphaRegularizer,!0,this.alphaConstraint);const s={};if(this.sharedAxes!=null)for(let o=1;o<e.length;++o)s[o]=e[o];this.inputSpec=[new at({ndim:e.length,axes:s})],this.built=!0}call(e,t){return e=me(e),jh(e,this.alpha.read())}getConfig(){const e={alphaInitializer:qe(this.alphaInitializer),alphaRegularizer:Le(this.alphaRegularizer),alphaConstraint:lt(this.alphaConstraint),sharedAxes:this.sharedAxes},t=super.getConfig();return Object.assign(e,t),e}}Kb.className="PReLU";Y(Kb);let Xb=class extends $e{constructor(e){if(super(e??{}),this.DEFAULT_ALPHA=1,e==null&&(e={}),e.alpha!=null&&e.alpha!==this.DEFAULT_ALPHA)throw new be(`Non-default alpha value (${e.alpha}) is not supported by the ELU layer yet.`);this.alpha=e.alpha==null?this.DEFAULT_ALPHA:e.alpha}call(e,t){const s=me(e);return sc(s)}computeOutputShape(e){return e}getConfig(){const e={alpha:this.alpha},t=super.getConfig();return Object.assign(e,t),e}};Xb.className="ELU";Y(Xb);class Yb extends $e{constructor(e){super(e??{}),this.DEFAULT_THETA=1,e==null&&(e={}),this.theta=e.theta==null?this.DEFAULT_THETA:e.theta}call(e,t){const s=me(e);return A(s,oe(Jt(s,this.theta),"float32"))}computeOutputShape(e){return e}getConfig(){const e={theta:this.theta},t=super.getConfig();return Object.assign(e,t),e}}Yb.className="ThresholdedReLU";Y(Yb);class Gd extends $e{constructor(e){super(e??{}),this.DEFAULT_AXIS=1,e==null&&(e={}),this.softmax=new Ud().apply,this.axis=e.axis==null?this.DEFAULT_AXIS:e.axis}call(e,t){return V(()=>{let s=me(e);const o=t.mask;if(o!=null){const r=A(fe(Ts(s.shape),oe(o,s.dtype)),Ee(-1e9));s=Q(s,r)}return this.axis instanceof Array?this.axis.length>1?Pn(fe(s,Vg(s,this.axis,!0))):this.softmax(s,this.axis[0]):this.softmax(s,this.axis)})}computeOutputShape(e){return e}getConfig(){const e={axis:this.axis},t=super.getConfig();return Object.assign(e,t),e}}Gd.className="Softmax";Y(Gd);function No(n,e,t){if(typeof n=="number")return oo(n,e);if(n.length!==e)throw new D(`The ${t} argument must be an integer or tuple of ${e} integers. Received: ${n.length} elements.`);for(let s=0;s<e;++s){const o=n[s];if(!DT(o))throw new D(`The ${t} argument must be an integer or tuple of ${e} integers. Received: ${JSON.stringify(n)} including a non-integer number ${o}`)}return n}function wn(n,e,t,s,o=1){if(n==null)return n;const r=e+(e-1)*(o-1);let i;return t==="same"?i=n:i=n-r+1,Math.floor((i+s-1)/s)}function En(n,e,t,s){if(n==null)return null;if(s==="valid")n=n*e+xs([t-e,0]);else if(s==="same")n=n*e;else throw new D(`Unsupport padding mode: ${s}.`);return n}function Hd(n,e){return V(()=>(et(e),e==="channelsFirst"?Ie(n,[0,2,3,1]):n))}function Zb(n,e){return V(()=>(et(e),e==="channelsFirst"?Ie(n,[0,2,3,4,1]):n))}function YE(n,e,t,s=1,o="valid",r,i=1){return V(()=>{if(r==null&&(r=$n()),et(r),n.shape.length!==3)throw new D(`The input of a conv1dWithBias operation should be 3, but is ${n.shape.length} instead.`);if(e.shape.length!==3)throw new D(`The kernel for a conv1dWithBias operation should be 3, but is ${e.shape.length} instead`);if(t!=null&&t.shape.length!==1)throw new D(`The bias for a conv1dWithBias operation should be 1, but is ${t.shape.length} instead`);if(r==="channelsFirst"&&(n=Ie(n,[0,2,1])),o==="causal")throw new be("The support for CAUSAL padding mode in conv1dWithBias is not implemented yet.");let a=Rg(n,e,s,o==="same"?"same":"valid","NWC",i);return t!=null&&(a=In(a,t)),a})}function Ff(n,e,t,s=[1,1],o="valid",r,i,a=null){return V(()=>{if(r==null&&(r=$n()),et(r),n.rank!==3&&n.rank!==4)throw new D(`conv2dWithBiasActivation expects input to be of rank 3 or 4, but received ${n.rank}.`);if(e.rank!==3&&e.rank!==4)throw new D(`conv2dWithBiasActivation expects kernel to be of rank 3 or 4, but received ${n.rank}.`);let l=Hd(n,r);if(o==="causal")throw new be("The support for CAUSAL padding mode in conv1dWithBias is not implemented yet.");return l=Zk({x:l,filter:e,strides:s,pad:o==="same"?"same":"valid",dilations:i,dataFormat:"NHWC",bias:t,activation:a}),r==="channelsFirst"&&(l=Ie(l,[0,3,1,2])),l})}function ZE(n,e,t,s=[1,1,1],o="valid",r,i){return V(()=>{if(r==null&&(r=$n()),et(r),n.rank!==4&&n.rank!==5)throw new D(`conv3dWithBias expects input to be of rank 4 or 5, but received ${n.rank}.`);if(e.rank!==4&&e.rank!==5)throw new D(`conv3dWithBias expects kernel to be of rank 4 or 5, but received ${n.rank}.`);let a=Zb(n,r);if(o==="causal")throw new be("The support for CAUSAL padding mode in conv3dWithBias is not implemented yet.");return a=J$(a,e,s,o==="same"?"same":"valid","NDHWC",i),t!=null&&(a=In(a,t)),r==="channelsFirst"&&(a=Ie(a,[0,4,1,2,3])),a})}class fc extends $e{constructor(e,t){if(super(t),this.bias=null,this.DEFAULT_KERNEL_INITIALIZER="glorotNormal",this.DEFAULT_BIAS_INITIALIZER="zeros",fc.verifyArgs(t),this.rank=e,ft(this.rank,"rank"),this.rank!==1&&this.rank!==2&&this.rank!==3)throw new be(`Convolution layer for rank other than 1, 2, or 3 (${this.rank}) is not implemented yet.`);if(this.kernelSize=No(t.kernelSize,e,"kernelSize"),this.strides=No(t.strides==null?1:t.strides,e,"strides"),this.padding=t.padding==null?"valid":t.padding,Qt(this.padding),this.dataFormat=t.dataFormat==null?"channelsLast":t.dataFormat,et(this.dataFormat),this.activation=ys(t.activation),this.useBias=t.useBias==null?!0:t.useBias,this.biasInitializer=Ge(t.biasInitializer||this.DEFAULT_BIAS_INITIALIZER),this.biasConstraint=ct(t.biasConstraint),this.biasRegularizer=He(t.biasRegularizer),this.activityRegularizer=He(t.activityRegularizer),this.dilationRate=No(t.dilationRate==null?1:t.dilationRate,e,"dilationRate"),this.rank===1&&Array.isArray(this.dilationRate)&&this.dilationRate.length!==1)throw new D(`dilationRate must be a number or an array of a single number for 1D convolution, but received ${JSON.stringify(this.dilationRate)}`);if(this.rank===2){if(typeof this.dilationRate=="number")this.dilationRate=[this.dilationRate,this.dilationRate];else if(this.dilationRate.length!==2)throw new D(`dilationRate must be a number or array of two numbers for 2D convolution, but received ${JSON.stringify(this.dilationRate)}`)}else if(this.rank===3){if(typeof this.dilationRate=="number")this.dilationRate=[this.dilationRate,this.dilationRate,this.dilationRate];else if(this.dilationRate.length!==3)throw new D(`dilationRate must be a number or array of three numbers for 3D convolution, but received ${JSON.stringify(this.dilationRate)}`)}}static verifyArgs(e){if(Tn("kernelSize"in e,"required key 'kernelSize' not in config"),typeof e.kernelSize!="number"&&!Rd(e.kernelSize,"number",1,3))throw new D(`BaseConv expects config.kernelSize to be number or number[] with length 1, 2, or 3, but received ${JSON.stringify(e.kernelSize)}.`)}getConfig(){const e={kernelSize:this.kernelSize,strides:this.strides,padding:this.padding,dataFormat:this.dataFormat,dilationRate:this.dilationRate,activation:bs(this.activation),useBias:this.useBias,biasInitializer:qe(this.biasInitializer),biasRegularizer:Le(this.biasRegularizer),activityRegularizer:Le(this.activityRegularizer),biasConstraint:lt(this.biasConstraint)},t=super.getConfig();return Object.assign(e,t),e}}class qo extends fc{constructor(e,t){super(e,t),this.kernel=null,qo.verifyArgs(t),this.filters=t.filters,ft(this.filters,"filters"),this.kernelInitializer=Ge(t.kernelInitializer||this.DEFAULT_KERNEL_INITIALIZER),this.kernelConstraint=ct(t.kernelConstraint),this.kernelRegularizer=He(t.kernelRegularizer)}build(e){e=Ne(e);const t=this.dataFormat==="channelsFirst"?1:e.length-1;if(e[t]==null)throw new D(`The channel dimension of the input should be defined. Found ${e[t]}`);const s=e[t],o=this.kernelSize.concat([s,this.filters]);this.kernel=this.addWeight("kernel",o,null,this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint),this.useBias&&(this.bias=this.addWeight("bias",[this.filters],null,this.biasInitializer,this.biasRegularizer,!0,this.biasConstraint)),this.inputSpec=[{ndim:this.rank+2,axes:{[t]:s}}],this.built=!0}call(e,t){return V(()=>{e=me(e);let s;const o=this.bias==null?null:this.bias.read(),r=Hx(this.activation.getClassName());if(r!=null&&this.rank===2)s=Ff(e,this.kernel.read(),o,this.strides,this.padding,this.dataFormat,this.dilationRate,r);else{if(this.rank===1)s=YE(e,this.kernel.read(),o,this.strides[0],this.padding,this.dataFormat,this.dilationRate[0]);else if(this.rank===2)s=Ff(e,this.kernel.read(),o,this.strides,this.padding,this.dataFormat,this.dilationRate);else if(this.rank===3)s=ZE(e,this.kernel.read(),o,this.strides,this.padding,this.dataFormat,this.dilationRate);else throw new be("convolutions greater than 3D are not implemented yet.");this.activation!=null&&(s=this.activation.apply(s))}return s})}computeOutputShape(e){e=Ne(e);const t=[],s=this.dataFormat==="channelsLast"?e.slice(1,e.length-1):e.slice(2);for(let r=0;r<s.length;++r){const i=wn(s[r],this.kernelSize[r],this.padding,this.strides[r],typeof this.dilationRate=="number"?this.dilationRate:this.dilationRate[r]);t.push(i)}let o=[e[0]];return this.dataFormat==="channelsLast"?(o=o.concat(t),o.push(this.filters)):(o.push(this.filters),o=o.concat(t)),o}getConfig(){const e={filters:this.filters,kernelInitializer:qe(this.kernelInitializer),kernelRegularizer:Le(this.kernelRegularizer),kernelConstraint:lt(this.kernelConstraint)},t=super.getConfig();return Object.assign(e,t),e}static verifyArgs(e){if(!("filters"in e)||typeof e.filters!="number"||e.filters<1)throw new D(`Convolution layer expected config.filters to be a 'number' > 0 but got ${JSON.stringify(e.filters)}`)}}class Wi extends qo{constructor(e){super(2,e),Wi.verifyArgs(e)}getConfig(){const e=super.getConfig();return delete e.rank,e}static verifyArgs(e){if(typeof e.kernelSize!="number"&&!Rd(e.kernelSize,"number",1,2))throw new D(`Conv2D expects config.kernelSize to be number or number[] with length 1 or 2, but received ${JSON.stringify(e.kernelSize)}.`)}}Wi.className="Conv2D";Y(Wi);class Ui extends qo{constructor(e){super(3,e),Ui.verifyArgs(e)}getConfig(){const e=super.getConfig();return delete e.rank,e}static verifyArgs(e){if(typeof e.kernelSize!="number"&&!(Array.isArray(e.kernelSize)&&(e.kernelSize.length===1||e.kernelSize.length===3)))throw new D(`Conv3D expects config.kernelSize to be number or [number, number, number], but received ${JSON.stringify(e.kernelSize)}.`)}}Ui.className="Conv3D";Y(Ui);class Jb extends Wi{constructor(e){if(super(e),this.inputSpec=[new at({ndim:4})],this.padding!=="same"&&this.padding!=="valid")throw new D(`Conv2DTranspose currently supports only padding modes 'same' and 'valid', but received padding mode ${this.padding}`)}build(e){if(e=Ne(e),e.length!==4)throw new D("Input should have rank 4; Received input shape: "+JSON.stringify(e));const t=this.dataFormat==="channelsFirst"?1:e.length-1;if(e[t]==null)throw new D("The channel dimension of the inputs should be defined. Found `None`.");const s=e[t],o=this.kernelSize.concat([this.filters,s]);this.kernel=this.addWeight("kernel",o,"float32",this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint),this.useBias&&(this.bias=this.addWeight("bias",[this.filters],"float32",this.biasInitializer,this.biasRegularizer,!0,this.biasConstraint)),this.inputSpec=[new at({ndim:4,axes:{[t]:s}})],this.built=!0}call(e,t){return V(()=>{let s=me(e);if(s.shape.length!==4)throw new D(`Conv2DTranspose.call() expects input tensor to be rank-4, but received a tensor of rank-${s.shape.length}`);const o=s.shape,r=o[0];let i,a;this.dataFormat==="channelsFirst"?(i=2,a=3):(i=1,a=2);const l=o[i],c=o[a],u=this.kernelSize[0],h=this.kernelSize[1],d=this.strides[0],p=this.strides[1],f=En(l,d,u,this.padding),m=En(c,p,h,this.padding),g=[r,f,m,this.filters];this.dataFormat!=="channelsLast"&&(s=Ie(s,[0,2,3,1]));let x=Dg(s,this.kernel.read(),g,this.strides,this.padding);return this.dataFormat!=="channelsLast"&&(x=Ie(x,[0,3,1,2])),this.bias!=null&&(x=In(x,this.bias.read(),this.dataFormat)),this.activation!=null&&(x=this.activation.apply(x)),x})}computeOutputShape(e){e=Ne(e);const t=e.slice();let s,o,r;this.dataFormat==="channelsFirst"?(s=1,o=2,r=3):(s=3,o=1,r=2);const i=this.kernelSize[0],a=this.kernelSize[1],l=this.strides[0],c=this.strides[1];return t[s]=this.filters,t[o]=En(t[o],l,i,this.padding),t[r]=En(t[r],c,a,this.padding),t}getConfig(){const e=super.getConfig();return delete e.dilationRate,e}}Jb.className="Conv2DTranspose";Y(Jb);class Qb extends Ui{constructor(e){if(super(e),this.inputSpec=[new at({ndim:5})],this.padding!=="same"&&this.padding!=="valid")throw new D(`Conv3DTranspose currently supports only padding modes 'same' and 'valid', but received padding mode ${this.padding}`)}build(e){if(e=Ne(e),e.length!==5)throw new D("Input should have rank 5; Received input shape: "+JSON.stringify(e));const t=this.dataFormat==="channelsFirst"?1:e.length-1;if(e[t]==null)throw new D("The channel dimension of the inputs should be defined. Found `None`.");const s=e[t],o=this.kernelSize.concat([this.filters,s]);this.kernel=this.addWeight("kernel",o,"float32",this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint),this.useBias&&(this.bias=this.addWeight("bias",[this.filters],"float32",this.biasInitializer,this.biasRegularizer,!0,this.biasConstraint)),this.inputSpec=[new at({ndim:5,axes:{[t]:s}})],this.built=!0}call(e,t){return V(()=>{let s=me(e);if(s.shape.length!==5)throw new D(`Conv3DTranspose.call() expects input tensor to be rank-4, but received a tensor of rank-${s.shape.length}`);const o=s.shape,r=o[0];let i,a,l;this.dataFormat==="channelsFirst"?(l=2,i=3,a=4):(l=1,i=2,a=3);const c=o[l],u=o[i],h=o[a],d=this.kernelSize[0],p=this.kernelSize[1],f=this.kernelSize[2],m=this.strides[0],g=this.strides[1],x=this.strides[2],b=En(c,m,d,this.padding),w=En(u,g,p,this.padding),y=En(h,x,f,this.padding),C=[r,b,w,y,this.filters];this.dataFormat!=="channelsLast"&&(s=Ie(s,[0,2,3,4,1]));let v=tv(s,this.kernel.read(),C,this.strides,this.padding);return this.dataFormat!=="channelsLast"&&(v=Ie(v,[0,4,1,2,3])),this.bias!==null&&(v=In(v,this.bias.read(),this.dataFormat)),this.activation!==null&&(v=this.activation.apply(v)),v})}computeOutputShape(e){e=Ne(e);const t=e.slice();let s,o,r,i;this.dataFormat==="channelsFirst"?(s=1,o=2,r=3,i=4):(s=4,o=1,r=2,i=3);const a=this.kernelSize[0],l=this.kernelSize[1],c=this.kernelSize[2],u=this.strides[0],h=this.strides[1],d=this.strides[2];return t[s]=this.filters,t[o]=En(t[o],u,a,this.padding),t[r]=En(t[r],h,l,this.padding),t[i]=En(t[i],d,c,this.padding),t}getConfig(){const e=super.getConfig();return delete e.dilationRate,e}}Qb.className="Conv3DTranspose";Y(Qb);class e0 extends qo{constructor(e,t){if(super(e,t),this.DEFAULT_DEPTHWISE_INITIALIZER="glorotUniform",this.DEFAULT_POINTWISE_INITIALIZER="glorotUniform",this.depthwiseKernel=null,this.pointwiseKernel=null,t.filters==null)throw new D("The `filters` configuration field is required by SeparableConv, but is unspecified.");if(t.kernelInitializer!=null||t.kernelRegularizer!=null||t.kernelConstraint!=null)throw new D("Fields kernelInitializer, kernelRegularizer and kernelConstraint are invalid for SeparableConv2D. Use depthwiseInitializer, depthwiseRegularizer, depthwiseConstraint, pointwiseInitializer, pointwiseRegularizer and pointwiseConstraint instead.");if(t.padding!=null&&t.padding!=="same"&&t.padding!=="valid")throw new D(`SeparableConv${this.rank}D supports only padding modes: 'same' and 'valid', but received ${JSON.stringify(t.padding)}`);this.depthMultiplier=t.depthMultiplier==null?1:t.depthMultiplier,this.depthwiseInitializer=Ge(t.depthwiseInitializer||this.DEFAULT_DEPTHWISE_INITIALIZER),this.depthwiseRegularizer=He(t.depthwiseRegularizer),this.depthwiseConstraint=ct(t.depthwiseConstraint),this.pointwiseInitializer=Ge(t.depthwiseInitializer||this.DEFAULT_POINTWISE_INITIALIZER),this.pointwiseRegularizer=He(t.pointwiseRegularizer),this.pointwiseConstraint=ct(t.pointwiseConstraint)}build(e){if(e=Ne(e),e.length<this.rank+2)throw new D(`Inputs to SeparableConv${this.rank}D should have rank ${this.rank+2}, but received input shape: ${JSON.stringify(e)}`);const t=this.dataFormat==="channelsFirst"?1:e.length-1;if(e[t]==null||e[t]<0)throw new D(`The channel dimension of the inputs should be defined, but found ${JSON.stringify(e[t])}`);const s=e[t],o=this.kernelSize.concat([s,this.depthMultiplier]),r=[];for(let a=0;a<this.rank;++a)r.push(1);r.push(s*this.depthMultiplier,this.filters);const i=!0;this.depthwiseKernel=this.addWeight("depthwise_kernel",o,"float32",this.depthwiseInitializer,this.depthwiseRegularizer,i,this.depthwiseConstraint),this.pointwiseKernel=this.addWeight("pointwise_kernel",r,"float32",this.pointwiseInitializer,this.pointwiseRegularizer,i,this.pointwiseConstraint),this.useBias?this.bias=this.addWeight("bias",[this.filters],"float32",this.biasInitializer,this.biasRegularizer,i,this.biasConstraint):this.bias=null,this.inputSpec=[new at({ndim:this.rank+2,axes:{[t]:s}})],this.built=!0}call(e,t){return V(()=>{e=me(e);let s;if(this.rank===1)throw new be("1D separable convolution is not implemented yet.");return this.rank===2&&(this.dataFormat==="channelsFirst"&&(e=Ie(e,[0,2,3,1])),s=Xg(e,this.depthwiseKernel.read(),this.pointwiseKernel.read(),this.strides,this.padding,this.dilationRate,"NHWC")),this.useBias&&(s=In(s,this.bias.read(),this.dataFormat)),this.activation!=null&&(s=this.activation.apply(s)),this.dataFormat==="channelsFirst"&&(s=Ie(s,[0,3,1,2])),s})}getConfig(){const e=super.getConfig();return delete e.rank,delete e.kernelInitializer,delete e.kernelRegularizer,delete e.kernelConstraint,e.depthwiseInitializer=qe(this.depthwiseInitializer),e.pointwiseInitializer=qe(this.pointwiseInitializer),e.depthwiseRegularizer=Le(this.depthwiseRegularizer),e.pointwiseRegularizer=Le(this.pointwiseRegularizer),e.depthwiseConstraint=lt(this.depthwiseConstraint),e.pointwiseConstraint=lt(this.pointwiseConstraint),e}}e0.className="SeparableConv";class t0 extends e0{constructor(e){super(2,e)}}t0.className="SeparableConv2D";Y(t0);class Gi extends qo{constructor(e){super(1,e),Gi.verifyArgs(e),this.inputSpec=[{ndim:3}]}getConfig(){const e=super.getConfig();return delete e.rank,delete e.dataFormat,e}static verifyArgs(e){if(typeof e.kernelSize!="number"&&!Rd(e.kernelSize,"number",1,1))throw new D(`Conv1D expects config.kernelSize to be number or number[] with length 1, but received ${JSON.stringify(e.kernelSize)}.`)}}Gi.className="Conv1D";Y(Gi);class n0 extends $e{constructor(e){super(e),typeof e.cropping=="number"?this.cropping=[[e.cropping,e.cropping],[e.cropping,e.cropping]]:typeof e.cropping[0]=="number"?this.cropping=[[e.cropping[0],e.cropping[0]],[e.cropping[1],e.cropping[1]]]:this.cropping=e.cropping,this.dataFormat=e.dataFormat===void 0?"channelsLast":e.dataFormat,this.inputSpec=[{ndim:4}]}computeOutputShape(e){return this.dataFormat==="channelsFirst"?[e[0],e[1],e[2]-this.cropping[0][0]-this.cropping[0][1],e[3]-this.cropping[1][0]-this.cropping[1][1]]:[e[0],e[1]-this.cropping[0][0]-this.cropping[0][1],e[2]-this.cropping[1][0]-this.cropping[1][1],e[3]]}call(e,t){return V(()=>{if(e=me(e),this.dataFormat==="channelsLast"){const s=ta(e,this.cropping[0][0],e.shape[1]-this.cropping[0][0]-this.cropping[0][1],2);return ta(s,this.cropping[1][0],e.shape[2]-this.cropping[1][1]-this.cropping[1][0],3)}else{const s=ta(e,this.cropping[0][0],e.shape[2]-this.cropping[0][0]-this.cropping[0][1],3);return ta(s,this.cropping[1][0],e.shape[3]-this.cropping[1][1]-this.cropping[1][0],4)}})}getConfig(){const e={cropping:this.cropping,dataFormat:this.dataFormat},t=super.getConfig();return Object.assign(e,t),e}}n0.className="Cropping2D";Y(n0);class s0 extends $e{constructor(e){super(e),this.DEFAULT_SIZE=[2,2],this.inputSpec=[{ndim:4}],this.size=e.size==null?this.DEFAULT_SIZE:e.size,this.dataFormat=e.dataFormat==null?"channelsLast":e.dataFormat,et(this.dataFormat),this.interpolation=e.interpolation==null?"nearest":e.interpolation,TT(this.interpolation)}computeOutputShape(e){if(this.dataFormat==="channelsFirst"){const t=e[2]==null?null:this.size[0]*e[2],s=e[3]==null?null:this.size[1]*e[3];return[e[0],e[1],t,s]}else{const t=e[1]==null?null:this.size[0]*e[1],s=e[2]==null?null:this.size[1]*e[2];return[e[0],t,s,e[3]]}}call(e,t){return V(()=>{let s=me(e);const o=s.shape;if(this.dataFormat==="channelsFirst"){s=Ie(s,[0,2,3,1]);const r=this.size[0]*o[2],i=this.size[1]*o[3],a=this.interpolation==="nearest"?qn.resizeNearestNeighbor(s,[r,i]):qn.resizeBilinear(s,[r,i]);return Ie(a,[0,3,1,2])}else{const r=this.size[0]*o[1],i=this.size[1]*o[2];return this.interpolation==="nearest"?qn.resizeNearestNeighbor(s,[r,i]):qn.resizeBilinear(s,[r,i])}})}getConfig(){const e={size:this.size,dataFormat:this.dataFormat,interpolation:this.interpolation},t=super.getConfig();return Object.assign(e,t),e}}s0.className="UpSampling2D";Y(s0);function JE(n,e,t=[1,1],s="valid",o,r){return V(()=>{o==null&&(o=$n()),et(o);let i=Hd(n,o);if(n.rank!==4)throw new D(`Input for depthwiseConv2d is required to be 4-D, but is instead ${n.rank}-D`);if(e.rank!==4)throw new D(`depthwiseKernel is required to be 4-D, but is instead ${e.rank}-D`);return i=Lh(i,e,t,s==="same"?"same":"valid","NHWC",r),o==="channelsFirst"&&(i=Ie(i,[0,3,1,2])),i})}class o0 extends fc{constructor(e){super(2,e),this.depthwiseKernel=null,this.depthMultiplier=e.depthMultiplier==null?1:e.depthMultiplier,this.depthwiseInitializer=Ge(e.depthwiseInitializer||this.DEFAULT_KERNEL_INITIALIZER),this.depthwiseConstraint=ct(e.depthwiseConstraint),this.depthwiseRegularizer=He(e.depthwiseRegularizer)}build(e){if(e=Ne(e),e.length<4)throw new D(`Inputs to DepthwiseConv2D should have rank 4. Received input shape: ${JSON.stringify(e)}.`);const t=this.dataFormat==="channelsFirst"?1:3;if(e[t]==null||e[t]<0)throw new D(`The channel dimension of the inputs to DepthwiseConv2D should be defined, but is not (${e[t]}).`);const s=e[t],o=[this.kernelSize[0],this.kernelSize[1],s,this.depthMultiplier];this.depthwiseKernel=this.addWeight("depthwise_kernel",o,null,this.depthwiseInitializer,this.depthwiseRegularizer,!0,this.depthwiseConstraint),this.useBias?this.bias=this.addWeight("bias",[s*this.depthMultiplier],null,this.biasInitializer,this.biasRegularizer,!0,this.biasConstraint):this.bias=null,this.built=!0}call(e,t){return V(()=>{e=me(e);let s=JE(e,this.depthwiseKernel.read(),this.strides,this.padding,this.dataFormat,null);return this.useBias&&(s=In(s,this.bias.read(),this.dataFormat)),this.activation!=null&&(s=this.activation.apply(s)),s})}computeOutputShape(e){e=Ne(e);const t=this.dataFormat==="channelsFirst"?e[2]:e[1],s=this.dataFormat==="channelsFirst"?e[3]:e[2],o=this.dataFormat==="channelsFirst"?e[1]*this.depthMultiplier:e[3]*this.depthMultiplier,r=wn(t,this.kernelSize[0],this.padding,this.strides[0]),i=wn(s,this.kernelSize[1],this.padding,this.strides[1]);return this.dataFormat==="channelsFirst"?[e[0],o,r,i]:[e[0],r,i,o]}getConfig(){const e=super.getConfig();return e.depthMultiplier=this.depthMultiplier,e.depthwiseInitializer=qe(this.depthwiseInitializer),e.depthwiseRegularizer=Le(this.depthwiseRegularizer),e.depthwiseConstraint=lt(this.depthwiseRegularizer),e}}o0.className="DepthwiseConv2D";Y(o0);function r0(n,e,t,s){if(Array.isArray(n)){if(e!=null||t!=null)throw new D("When inputs is an array, neither initialState or constants should be provided");s!=null&&(t=n.slice(n.length-s,n.length),n=n.slice(0,n.length-s)),n.length>1&&(e=n.slice(1,n.length)),n=n[0]}function o(r){return r==null||Array.isArray(r)?r:[r]}return e=o(e),t=o(t),{inputs:n,initialState:e,constants:t}}function i0(n,e,t,s=!1,o,r,i=!1,a=!1){return V(()=>{const l=e.shape.length;if(l<3)throw new D(`Input should be at least 3D, but is ${l}D.`);const c=[1,0].concat(Cn(2,l));e=Ie(e,c),i&&console.warn("Backend rnn(): the unroll = true option is not applicable to the imperative deeplearn.js backend."),o!=null&&(o=oe(oe(o,"bool"),"float32"),o.rank===l-1&&(o=_t(o,-1)),o=Ie(o,c)),s&&(e=to(e,0),o!=null&&(o=to(o,0)));const u=[];let h,d=t;const p=e.shape[0],f=no(e);let m;o!=null&&(m=no(o));for(let x=0;x<p;++x){const b=f[x],w=V(()=>n(b,d));if(o==null)h=w[0],d=w[1];else{const y=V(()=>{const C=m[x],v=fe(ln(C),C),N=Q(A(w[0],C),A(d[0],v)),T=d.map((S,I)=>Q(A(w[1][I],C),A(S,v)));return{output:N,newStates:T}});h=y.output,d=y.newStates}a&&u.push(h)}let g;return a&&(g=Yn(u,1)),[h,g,d]})}class Rs extends $e{constructor(e){super(e);let t;if(e.cell==null)throw new D("cell property is missing for the constructor of RNN.");if(Array.isArray(e.cell)?t=new Xd({cells:e.cell}):t=e.cell,t.stateSize==null)throw new D("The RNN cell should have an attribute `stateSize` (tuple of integers, one integer per RNN state).");this.cell=t,this.returnSequences=e.returnSequences==null?!1:e.returnSequences,this.returnState=e.returnState==null?!1:e.returnState,this.goBackwards=e.goBackwards==null?!1:e.goBackwards,this._stateful=e.stateful==null?!1:e.stateful,this.unroll=e.unroll==null?!1:e.unroll,this.supportsMasking=!0,this.inputSpec=[new at({ndim:3})],this.stateSpec=null,this.states_=null,this.numConstants=null,this.keptStates=[]}getStates(){if(this.states_==null){const e=Array.isArray(this.cell.stateSize)?this.cell.stateSize.length:1;return Cn(0,e).map(t=>null)}else return this.states_}setStates(e){this.states_=e}computeOutputShape(e){bu(e)&&(e=e[0]),e=e;let t=this.cell.stateSize;Array.isArray(t)||(t=[t]);const s=t[0];let o;if(this.returnSequences?o=[e[0],e[1],s]:o=[e[0],s],this.returnState){const r=[];for(const i of t)r.push([e[0],i]);return[o].concat(r)}else return o}computeMask(e,t){return V(()=>{Array.isArray(t)&&(t=t[0]);const s=this.returnSequences?t:null;if(this.returnState){const o=this.states.map(r=>null);return[s].concat(o)}else return s})}get states(){if(this.states_==null){const e=Array.isArray(this.cell.stateSize)?this.cell.stateSize.length:1,t=[];for(let s=0;s<e;++s)t.push(null);return t}else return this.states_}set states(e){this.states_=e}build(e){if(this.numConstants!=null)throw new be("Constants support is not implemented in RNN yet.");bu(e)&&(e=e[0]),e=e;const t=this.stateful?e[0]:null,s=e.slice(2);this.inputSpec[0]=new at({shape:[t,null,...s]});const o=[e[0]].concat(e.slice(2));this.cell.build(o);let r;if(Array.isArray(this.cell.stateSize)?r=this.cell.stateSize:r=[this.cell.stateSize],this.stateSpec!=null){if(!Re(this.stateSpec.map(i=>i.shape[i.shape.length-1]),r))throw new D(`An initialState was passed that is not compatible with cell.stateSize. Received stateSpec=${this.stateSpec}; However cell.stateSize is ${this.cell.stateSize}`)}else this.stateSpec=r.map(i=>new at({shape:[null,i]}));this.stateful&&this.resetStates()}resetStates(e,t=!1){V(()=>{if(!this.stateful)throw new Nn("Cannot call resetStates() on an RNN Layer that is not stateful.");const s=this.inputSpec[0].shape[0];if(s==null)throw new D("If an RNN is stateful, it needs to know its batch size. Specify the batch size of your input tensors: \n- If using a Sequential model, specify the batch size by passing a `batchInputShape` option to your first layer.\n- If using the functional API, specify the batch size by passing a `batchShape` option to your Input layer.");if(this.states_==null)Array.isArray(this.cell.stateSize)?this.states_=this.cell.stateSize.map(o=>st([s,o])):this.states_=[st([s,this.cell.stateSize])];else if(e==null)ve(this.states_),this.keptStates!=null&&(ve(this.keptStates),this.keptStates=[]),Array.isArray(this.cell.stateSize)?this.states_=this.cell.stateSize.map(o=>st([s,o])):this.states_[0]=st([s,this.cell.stateSize]);else{if(Array.isArray(e)||(e=[e]),e.length!==this.states_.length)throw new D(`Layer ${this.name} expects ${this.states_.length} state(s), but it received ${e.length} state value(s). Input received: ${e}`);t===!0?this.keptStates.push(this.states_.slice()):ve(this.states_);for(let o=0;o<this.states_.length;++o){const r=e[o],i=Array.isArray(this.cell.stateSize)?this.cell.stateSize[o]:this.cell.stateSize,a=[s,i];if(!Re(r.shape,a))throw new D(`State ${o} is incompatible with layer ${this.name}: expected shape=${a}, received shape=${r.shape}`);this.states_[o]=r}}this.states_=this.states_.map(o=>Fn(o.clone()))})}apply(e,t){let s=t==null?null:t.initialState,o=t==null?null:t.constants;t==null&&(t={});const r=r0(e,s,o,this.numConstants);e=r.inputs,s=r.initialState,o=r.constants;let i=[],a=[];if(s!=null){t.initialState=s,i=i.concat(s),this.stateSpec=[];for(const c of s)this.stateSpec.push(new at({shape:c.shape}));a=a.concat(this.stateSpec)}if(o!=null&&(t.constants=o,i=i.concat(o),this.numConstants=o.length),i[0]instanceof zn){const c=[e].concat(i),u=this.inputSpec.concat(a),h=this.inputSpec;this.inputSpec=u;const d=super.apply(c,t);return this.inputSpec=h,d}else return super.apply(e,t)}call(e,t){return V(()=>{const s=t==null?null:t.mask,o=t==null?null:t.training;let r=t==null?null:t.initialState;e=me(e),r==null&&(this.stateful?r=this.states_:r=this.getInitialState(e));const i=Array.isArray(this.cell.stateSize)?this.cell.stateSize.length:1;if(r.length!==i)throw new D(`RNN Layer has ${i} state(s) but was passed ${r.length} initial state(s).`);this.unroll&&console.warn("Ignoring unroll = true for RNN layer, due to imperative backend.");const a={training:o},c=i0((f,m)=>{const g=this.cell.call([f].concat(m),a);return[g[0],g.slice(1)]},e,r,this.goBackwards,s,null,this.unroll,this.returnSequences),u=c[0],h=c[1],d=c[2];this.stateful&&this.resetStates(d,o);const p=this.returnSequences?h:u;return this.returnState?[p].concat(d):p})}getInitialState(e){return V(()=>{let t=st(e.shape);return t=ue(t,[1,2]),t=Mi(t),Array.isArray(this.cell.stateSize)?this.cell.stateSize.map(s=>s>1?gu(t,[1,s]):t):this.cell.stateSize>1?[gu(t,[1,this.cell.stateSize])]:[t]})}get trainableWeights(){return this.trainable?this.cell.trainableWeights:[]}get nonTrainableWeights(){return this.trainable?this.cell.nonTrainableWeights:this.cell.weights}setFastWeightInitDuringBuild(e){super.setFastWeightInitDuringBuild(e),this.cell!=null&&this.cell.setFastWeightInitDuringBuild(e)}getConfig(){const e=super.getConfig(),t={returnSequences:this.returnSequences,returnState:this.returnState,goBackwards:this.goBackwards,stateful:this.stateful,unroll:this.unroll};this.numConstants!=null&&(t.numConstants=this.numConstants);const s=this.cell.getConfig();return this.getClassName()===Rs.className&&(t.cell={className:this.cell.getClassName(),config:s}),Object.assign(Object.assign(Object.assign({},s),e),t)}static fromConfig(e,t,s={}){const o=t.cell,r=Kn(o,s);return new e(Object.assign(t,{cell:r}))}}Rs.className="RNN";Y(Rs);class mc extends $e{}class jd extends mc{constructor(e){super(e),this.DEFAULT_ACTIVATION="tanh",this.DEFAULT_KERNEL_INITIALIZER="glorotNormal",this.DEFAULT_RECURRENT_INITIALIZER="orthogonal",this.DEFAULT_BIAS_INITIALIZER="zeros",this.units=e.units,ft(this.units,"units"),this.activation=ys(e.activation==null?this.DEFAULT_ACTIVATION:e.activation),this.useBias=e.useBias==null?!0:e.useBias,this.kernelInitializer=Ge(e.kernelInitializer||this.DEFAULT_KERNEL_INITIALIZER),this.recurrentInitializer=Ge(e.recurrentInitializer||this.DEFAULT_RECURRENT_INITIALIZER),this.biasInitializer=Ge(e.biasInitializer||this.DEFAULT_BIAS_INITIALIZER),this.kernelRegularizer=He(e.kernelRegularizer),this.recurrentRegularizer=He(e.recurrentRegularizer),this.biasRegularizer=He(e.biasRegularizer),this.kernelConstraint=ct(e.kernelConstraint),this.recurrentConstraint=ct(e.recurrentConstraint),this.biasConstraint=ct(e.biasConstraint),this.dropout=Oo([1,xs([0,e.dropout==null?0:e.dropout])]),this.recurrentDropout=Oo([1,xs([0,e.recurrentDropout==null?0:e.recurrentDropout])]),this.dropoutFunc=e.dropoutFunc,this.stateSize=this.units,this.dropoutMask=null,this.recurrentDropoutMask=null}build(e){e=Ne(e),this.kernel=this.addWeight("kernel",[e[e.length-1],this.units],null,this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint),this.recurrentKernel=this.addWeight("recurrent_kernel",[this.units,this.units],null,this.recurrentInitializer,this.recurrentRegularizer,!0,this.recurrentConstraint),this.useBias?this.bias=this.addWeight("bias",[this.units],null,this.biasInitializer,this.biasRegularizer,!0,this.biasConstraint):this.bias=null,this.built=!0}call(e,t){return V(()=>{if(e=e,e.length!==2)throw new D(`SimpleRNNCell expects 2 input Tensors, got ${e.length}.`);let s=e[1];e=e[0];const o=t.training==null?!1:t.training;0<this.dropout&&this.dropout<1&&this.dropoutMask==null&&(this.dropoutMask=ws({ones:()=>ln(e),rate:this.dropout,training:o,dropoutFunc:this.dropoutFunc})),0<this.recurrentDropout&&this.recurrentDropout<1&&this.recurrentDropoutMask==null&&(this.recurrentDropoutMask=ws({ones:()=>ln(s),rate:this.recurrentDropout,training:o,dropoutFunc:this.dropoutFunc}));let r;const i=this.dropoutMask,a=this.recurrentDropoutMask;i!=null?r=Ln(A(e,i),this.kernel.read()):r=Ln(e,this.kernel.read()),this.bias!=null&&(r=In(r,this.bias.read())),a!=null&&(s=A(s,a));let l=Q(r,Ln(s,this.recurrentKernel.read()));return this.activation!=null&&(l=this.activation.apply(l)),[l,l]})}getConfig(){const e=super.getConfig(),t={units:this.units,activation:bs(this.activation),useBias:this.useBias,kernelInitializer:qe(this.kernelInitializer),recurrentInitializer:qe(this.recurrentInitializer),biasInitializer:qe(this.biasInitializer),kernelRegularizer:Le(this.kernelRegularizer),recurrentRegularizer:Le(this.recurrentRegularizer),biasRegularizer:Le(this.biasRegularizer),activityRegularizer:Le(this.activityRegularizer),kernelConstraint:lt(this.kernelConstraint),recurrentConstraint:lt(this.recurrentConstraint),biasConstraint:lt(this.biasConstraint),dropout:this.dropout,recurrentDropout:this.recurrentDropout};return Object.assign(Object.assign({},e),t)}}jd.className="SimpleRNNCell";Y(jd);class a0 extends Rs{constructor(e){e.cell=new jd(e),super(e)}call(e,t){return V(()=>{this.cell.dropoutMask!=null&&(ve(this.cell.dropoutMask),this.cell.dropoutMask=null),this.cell.recurrentDropoutMask!=null&&(ve(this.cell.recurrentDropoutMask),this.cell.recurrentDropoutMask=null);const s=t==null?null:t.mask,o=t==null?null:t.training,r=t==null?null:t.initialState;return super.call(e,{mask:s,training:o,initialState:r})})}static fromConfig(e,t){return new e(t)}}a0.className="SimpleRNN";Y(a0);class qd extends mc{constructor(e){if(super(e),this.DEFAULT_ACTIVATION="tanh",this.DEFAULT_RECURRENT_ACTIVATION="hardSigmoid",this.DEFAULT_KERNEL_INITIALIZER="glorotNormal",this.DEFAULT_RECURRENT_INITIALIZER="orthogonal",this.DEFAULT_BIAS_INITIALIZER="zeros",e.resetAfter)throw new D("GRUCell does not support reset_after parameter set to true.");this.units=e.units,ft(this.units,"units"),this.activation=ys(e.activation===void 0?this.DEFAULT_ACTIVATION:e.activation),this.recurrentActivation=ys(e.recurrentActivation===void 0?this.DEFAULT_RECURRENT_ACTIVATION:e.recurrentActivation),this.useBias=e.useBias==null?!0:e.useBias,this.kernelInitializer=Ge(e.kernelInitializer||this.DEFAULT_KERNEL_INITIALIZER),this.recurrentInitializer=Ge(e.recurrentInitializer||this.DEFAULT_RECURRENT_INITIALIZER),this.biasInitializer=Ge(e.biasInitializer||this.DEFAULT_BIAS_INITIALIZER),this.kernelRegularizer=He(e.kernelRegularizer),this.recurrentRegularizer=He(e.recurrentRegularizer),this.biasRegularizer=He(e.biasRegularizer),this.kernelConstraint=ct(e.kernelConstraint),this.recurrentConstraint=ct(e.recurrentConstraint),this.biasConstraint=ct(e.biasConstraint),this.dropout=Oo([1,xs([0,e.dropout==null?0:e.dropout])]),this.recurrentDropout=Oo([1,xs([0,e.recurrentDropout==null?0:e.recurrentDropout])]),this.dropoutFunc=e.dropoutFunc,this.implementation=e.implementation,this.stateSize=this.units,this.dropoutMask=null,this.recurrentDropoutMask=null}build(e){e=Ne(e);const t=e[e.length-1];this.kernel=this.addWeight("kernel",[t,this.units*3],null,this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint),this.recurrentKernel=this.addWeight("recurrent_kernel",[this.units,this.units*3],null,this.recurrentInitializer,this.recurrentRegularizer,!0,this.recurrentConstraint),this.useBias?this.bias=this.addWeight("bias",[this.units*3],null,this.biasInitializer,this.biasRegularizer,!0,this.biasConstraint):this.bias=null,this.built=!0}call(e,t){return V(()=>{if(e=e,e.length!==2)throw new D(`GRUCell expects 2 input Tensors (inputs, h, c), got ${e.length}.`);const s=t.training==null?!1:t.training;let o=e[1];e=e[0],0<this.dropout&&this.dropout<1&&this.dropoutMask==null&&(this.dropoutMask=ws({ones:()=>ln(e),rate:this.dropout,training:s,count:3,dropoutFunc:this.dropoutFunc})),0<this.recurrentDropout&&this.recurrentDropout<1&&this.recurrentDropoutMask==null&&(this.recurrentDropoutMask=ws({ones:()=>ln(o),rate:this.recurrentDropout,training:s,count:3,dropoutFunc:this.dropoutFunc}));const r=this.dropoutMask,i=this.recurrentDropoutMask;let a,l,c;0<this.dropout&&this.dropout<1&&(e=A(e,r[0]));let u=Ln(e,this.kernel.read());this.useBias&&(u=In(u,this.bias.read())),0<this.recurrentDropout&&this.recurrentDropout<1&&(o=A(o,i[0]));const h=this.recurrentKernel.read(),[d,p]=Yt(h,[2*this.units,this.units],h.rank-1),f=Ln(o,d),[m,g,x]=Yt(u,3,u.rank-1),[b,w]=Yt(f,2,f.rank-1);a=this.recurrentActivation.apply(Q(m,b)),l=this.recurrentActivation.apply(Q(g,w));const y=Ln(A(l,o),p);c=this.activation.apply(Q(x,y));const C=Q(A(a,o),A(Q(1,Ze(a)),c));return[C,C]})}getConfig(){const e=super.getConfig(),t={units:this.units,activation:bs(this.activation),recurrentActivation:bs(this.recurrentActivation),useBias:this.useBias,kernelInitializer:qe(this.kernelInitializer),recurrentInitializer:qe(this.recurrentInitializer),biasInitializer:qe(this.biasInitializer),kernelRegularizer:Le(this.kernelRegularizer),recurrentRegularizer:Le(this.recurrentRegularizer),biasRegularizer:Le(this.biasRegularizer),activityRegularizer:Le(this.activityRegularizer),kernelConstraint:lt(this.kernelConstraint),recurrentConstraint:lt(this.recurrentConstraint),biasConstraint:lt(this.biasConstraint),dropout:this.dropout,recurrentDropout:this.recurrentDropout,implementation:this.implementation,resetAfter:!1};return Object.assign(Object.assign({},e),t)}}qd.className="GRUCell";Y(qd);class l0 extends Rs{constructor(e){e.implementation===0&&console.warn("`implementation=0` has been deprecated, and now defaults to `implementation=1`. Please update your layer call."),e.cell=new qd(e),super(e)}call(e,t){return V(()=>{this.cell.dropoutMask!=null&&(ve(this.cell.dropoutMask),this.cell.dropoutMask=null),this.cell.recurrentDropoutMask!=null&&(ve(this.cell.recurrentDropoutMask),this.cell.recurrentDropoutMask=null);const s=t==null?null:t.mask,o=t==null?null:t.training,r=t==null?null:t.initialState;return super.call(e,{mask:s,training:o,initialState:r})})}static fromConfig(e,t){return t.implmentation===0&&(t.implementation=1),new e(t)}}l0.className="GRU";Y(l0);class gc extends mc{constructor(e){super(e),this.DEFAULT_ACTIVATION="tanh",this.DEFAULT_RECURRENT_ACTIVATION="hardSigmoid",this.DEFAULT_KERNEL_INITIALIZER="glorotNormal",this.DEFAULT_RECURRENT_INITIALIZER="orthogonal",this.DEFAULT_BIAS_INITIALIZER="zeros",this.units=e.units,ft(this.units,"units"),this.activation=ys(e.activation===void 0?this.DEFAULT_ACTIVATION:e.activation),this.recurrentActivation=ys(e.recurrentActivation===void 0?this.DEFAULT_RECURRENT_ACTIVATION:e.recurrentActivation),this.useBias=e.useBias==null?!0:e.useBias,this.kernelInitializer=Ge(e.kernelInitializer||this.DEFAULT_KERNEL_INITIALIZER),this.recurrentInitializer=Ge(e.recurrentInitializer||this.DEFAULT_RECURRENT_INITIALIZER),this.biasInitializer=Ge(e.biasInitializer||this.DEFAULT_BIAS_INITIALIZER),this.unitForgetBias=e.unitForgetBias,this.kernelRegularizer=He(e.kernelRegularizer),this.recurrentRegularizer=He(e.recurrentRegularizer),this.biasRegularizer=He(e.biasRegularizer),this.kernelConstraint=ct(e.kernelConstraint),this.recurrentConstraint=ct(e.recurrentConstraint),this.biasConstraint=ct(e.biasConstraint),this.dropout=Oo([1,xs([0,e.dropout==null?0:e.dropout])]),this.recurrentDropout=Oo([1,xs([0,e.recurrentDropout==null?0:e.recurrentDropout])]),this.dropoutFunc=e.dropoutFunc,this.implementation=e.implementation,this.stateSize=[this.units,this.units],this.dropoutMask=null,this.recurrentDropoutMask=null}build(e){var t;e=Ne(e);const s=e[e.length-1];this.kernel=this.addWeight("kernel",[s,this.units*4],null,this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint),this.recurrentKernel=this.addWeight("recurrent_kernel",[this.units,this.units*4],null,this.recurrentInitializer,this.recurrentRegularizer,!0,this.recurrentConstraint);let o;if(this.useBias){if(this.unitForgetBias){const r=this.biasInitializer,i=this.units;o=new(t=class extends un{apply(l,c){const u=r.apply([i]),h=new Ad().apply([i]),d=r.apply([i*2]);return gf(gf(u,h),d)}},t.className="CustomInit",t)}else o=this.biasInitializer;this.bias=this.addWeight("bias",[this.units*4],null,o,this.biasRegularizer,!0,this.biasConstraint)}else this.bias=null;this.built=!0}call(e,t){return V(()=>{const s=t.training==null?!1:t.training;if(e=e,e.length!==3)throw new D(`LSTMCell expects 3 input Tensors (inputs, h, c), got ${e.length}.`);let o=e[1];const r=e[2];e=e[0],0<this.dropout&&this.dropout<1&&this.dropoutMask==null&&(this.dropoutMask=ws({ones:()=>ln(e),rate:this.dropout,training:s,count:4,dropoutFunc:this.dropoutFunc})),0<this.recurrentDropout&&this.recurrentDropout<1&&this.recurrentDropoutMask==null&&(this.recurrentDropoutMask=ws({ones:()=>ln(o),rate:this.recurrentDropout,training:s,count:4,dropoutFunc:this.dropoutFunc}));const i=this.dropoutMask,a=this.recurrentDropoutMask;let l,c,u,h;0<this.dropout&&this.dropout<1&&(e=A(e,i[0]));let d=Ln(e,this.kernel.read());0<this.recurrentDropout&&this.recurrentDropout<1&&(o=A(o,a[0])),d=Q(d,Ln(o,this.recurrentKernel.read())),this.useBias&&(d=In(d,this.bias.read()));const[p,f,m,g]=Yt(d,4,d.rank-1);l=this.recurrentActivation.apply(p),c=this.recurrentActivation.apply(f),u=Q(A(c,r),A(l,this.activation.apply(m))),h=this.recurrentActivation.apply(g);const x=A(h,this.activation.apply(u));return[x,x,u]})}getConfig(){const e=super.getConfig(),t={units:this.units,activation:bs(this.activation),recurrentActivation:bs(this.recurrentActivation),useBias:this.useBias,kernelInitializer:qe(this.kernelInitializer),recurrentInitializer:qe(this.recurrentInitializer),biasInitializer:qe(this.biasInitializer),unitForgetBias:this.unitForgetBias,kernelRegularizer:Le(this.kernelRegularizer),recurrentRegularizer:Le(this.recurrentRegularizer),biasRegularizer:Le(this.biasRegularizer),activityRegularizer:Le(this.activityRegularizer),kernelConstraint:lt(this.kernelConstraint),recurrentConstraint:lt(this.recurrentConstraint),biasConstraint:lt(this.biasConstraint),dropout:this.dropout,recurrentDropout:this.recurrentDropout,implementation:this.implementation};return Object.assign(Object.assign({},e),t)}}gc.className="LSTMCell";Y(gc);class Kd extends Rs{constructor(e){e.implementation===0&&console.warn("`implementation=0` has been deprecated, and now defaults to `implementation=1`. Please update your layer call."),e.cell=new gc(e),super(e)}call(e,t){return V(()=>{this.cell.dropoutMask!=null&&(ve(this.cell.dropoutMask),this.cell.dropoutMask=null),this.cell.recurrentDropoutMask!=null&&(ve(this.cell.recurrentDropoutMask),this.cell.recurrentDropoutMask=null);const s=t==null?null:t.mask,o=t==null?null:t.training,r=t==null?null:t.initialState;return super.call(e,{mask:s,training:o,initialState:r})})}static fromConfig(e,t){return t.implmentation===0&&(t.implementation=1),new e(t)}}Kd.className="LSTM";Y(Kd);class Xd extends mc{constructor(e){super(e),this.cells=e.cells}get stateSize(){const e=[];for(const t of this.cells.slice().reverse())Array.isArray(t.stateSize)?e.push(...t.stateSize):e.push(t.stateSize);return e}call(e,t){return V(()=>{e=e;let s=e.slice(1);const o=[];for(const a of this.cells.slice().reverse())Array.isArray(a.stateSize)?o.push(s.splice(0,a.stateSize.length)):o.push(s.splice(0,1));o.reverse();const r=[];let i;for(let a=0;a<this.cells.length;++a){const l=this.cells[a];s=o[a],a===0?i=[e[0]].concat(s):i=[i[0]].concat(s),i=l.call(i,t),r.push(i.slice(1))}s=[];for(const a of r.slice().reverse())s.push(...a);return[i[0]].concat(s)})}build(e){bu(e)&&(e=e[0]),e=e;let t;this.cells.forEach((s,o)=>{Hs(`RNNCell_${o}`,()=>{s.build(e),Array.isArray(s.stateSize)?t=s.stateSize[0]:t=s.stateSize,e=[e[0],t]})}),this.built=!0}getConfig(){const e=super.getConfig(),t=r=>({className:r.getClassName(),config:r.getConfig()}),o={cells:this.cells.map(t)};return Object.assign(Object.assign({},e),o)}static fromConfig(e,t,s={}){const o=[];for(const r of t.cells)o.push(Kn(r,s));return new e({cells:o})}get trainableWeights(){if(!this.trainable)return[];const e=[];for(const t of this.cells)e.push(...t.trainableWeights);return e}get nonTrainableWeights(){const e=[];for(const t of this.cells)e.push(...t.nonTrainableWeights);if(!this.trainable){const t=[];for(const s of this.cells)t.push(...s.trainableWeights);return t.concat(e)}return e}getWeights(){const e=[];for(const t of this.cells)e.push(...t.weights);return yu(e)}setWeights(e){const t=[];for(const s of this.cells){const o=s.weights.length,r=e.splice(o);for(let i=0;i<s.weights.length;++i)t.push([s.weights[i],r[i]])}Bd(t)}}Xd.className="StackedRNNCells";Y(Xd);function ws(n){const{ones:e,rate:t,training:s=!1,count:o=1,dropoutFunc:r}=n,i=()=>r!=null?r(e(),t):Jx(e(),t),a=()=>Bi(i,e,s);return!o||o<=1?Fn(a().clone()):Array(o).fill(void 0).map(a).map(c=>Fn(c.clone()))}var QE=function(n,e){var t={};for(var s in n)Object.prototype.hasOwnProperty.call(n,s)&&e.indexOf(s)<0&&(t[s]=n[s]);if(n!=null&&typeof Object.getOwnPropertySymbols=="function")for(var o=0,s=Object.getOwnPropertySymbols(n);o<s.length;o++)e.indexOf(s[o])<0&&Object.prototype.propertyIsEnumerable.call(n,s[o])&&(t[s[o]]=n[s[o]]);return t};class c0 extends Rs{constructor(e){if(e.unroll)throw new be("Unrolling is not possible with convolutional RNNs.");if(Array.isArray(e.cell))throw new be("It is not possible at the moment to stack convolutional cells.");super(e),this.inputSpec=[new at({ndim:5})]}call(e,t){return V(()=>{if(this.cell.dropoutMask!=null&&(ve(this.cell.dropoutMask),this.cell.dropoutMask=null),this.cell.recurrentDropoutMask!=null&&(ve(this.cell.recurrentDropoutMask),this.cell.recurrentDropoutMask=null),t&&t.constants)throw new D("ConvRNN2D cell does not support constants");const s=t==null?null:t.mask,o=t==null?null:t.training,r=t==null?null:t.initialState;return super.call(e,{mask:s,training:o,initialState:r})})}computeOutputShape(e){let t=this.computeSingleOutputShape(e);return this.returnSequences||(t=[t[0],...t.slice(2)]),this.returnState&&(t=[t,...Array(2).fill([e[0],...t.slice(-3)])]),t}getInitialState(e){return V(()=>{const{stateSize:t}=this.cell,s=e.shape,o=this.computeSingleOutputShape(s),r=[o[0],...o.slice(2)],i=st(r);return Array.isArray(t)?Array(t.length).fill(i):[i]})}resetStates(e,t=!1){V(()=>{if(!this.stateful)throw new Nn("Cannot call resetStates() on an RNN Layer that is not stateful.");const s=this.inputSpec[0].shape,o=this.computeSingleOutputShape(s),r=[o[0],...o.slice(2)];if(s[0]==null)throw new D("If an RNN is stateful, it needs to know its batch size. Specify the batch size of your input tensors: \n- If using a Sequential model, specify the batch size by passing a `batchInputShape` option to your first layer.\n- If using the functional API, specify the batch size by passing a `batchShape` option to your Input layer.");if(this.getStates()==null)Array.isArray(this.cell.stateSize)?this.states_=this.cell.stateSize.map(()=>st(r)):this.states_=[st(r)];else if(e==null)ve(this.states_),this.keptStates!=null&&(ve(this.keptStates),this.keptStates=[]),Array.isArray(this.cell.stateSize)?this.states_=this.cell.stateSize.map(()=>st(r)):this.states_[0]=st(r);else{if(Array.isArray(e)||(e=[e]),e.length!==this.states_.length)throw new D(`Layer ${this.name} expects ${this.states_.length} state(s), but it received ${e.length} state value(s). Input received: ${e}`);t?this.keptStates.push(this.states_.slice()):ve(this.states_);for(let a=0;a<this.states_.length;++a){const l=e[a],c=r;if(!Re(l.shape,c))throw new D(`State ${a} is incompatible with layer ${this.name}: expected shape=${c}, received shape=${l.shape}`);this.states_[a]=l}}this.states_=this.states_.map(a=>Fn(a.clone()))})}computeSingleOutputShape(e){const{dataFormat:t,filters:s,kernelSize:o,padding:r,strides:i,dilationRate:a}=this.cell,l=t==="channelsFirst",c=e[l?3:2],u=e[l?4:3],h=wn(c,o[0],r,i[0],a[0]),d=wn(u,o[1],r,i[1],a[1]);return[...e.slice(0,2),...l?[s,h,d]:[h,d,s]]}}c0.className="ConvRNN2D";class Yd extends gc{constructor(e){const{filters:t,kernelSize:s,strides:o,padding:r,dataFormat:i,dilationRate:a}=e;super(Object.assign(Object.assign({},e),{units:t})),this.filters=t,ft(this.filters,"filters"),this.kernelSize=No(s,2,"kernelSize"),this.kernelSize.forEach(l=>ft(l,"kernelSize")),this.strides=No(o||1,2,"strides"),this.strides.forEach(l=>ft(l,"strides")),this.padding=r||"valid",Qt(this.padding),this.dataFormat=i||"channelsLast",et(this.dataFormat),this.dilationRate=No(a||1,2,"dilationRate"),this.dilationRate.forEach(l=>ft(l,"dilationRate"))}build(e){var t;e=Ne(e);const s=this.dataFormat==="channelsFirst"?1:e.length-1;if(e[s]==null)throw new D(`The channel dimension of the input should be defined. Found ${e[s]}`);const o=e[s],r=4,i=this.kernelSize.concat([o,this.filters*r]);this.kernel=this.addWeight("kernel",i,null,this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint);const a=this.kernelSize.concat([this.filters,this.filters*r]);if(this.recurrentKernel=this.addWeight("recurrent_kernel",a,null,this.recurrentInitializer,this.recurrentRegularizer,!0,this.recurrentConstraint),this.useBias){let l;if(this.unitForgetBias){const c=this.biasInitializer,u=this.filters;l=new(t=class extends un{apply(d,p){const f=c.apply([u]),m=Ts([u]),g=c.apply([u*2]);return Dd([f,m,g])}},t.className="CustomInit",t)}else l=this.biasInitializer;this.bias=this.addWeight("bias",[this.filters*r],null,l,this.biasRegularizer,!0,this.biasConstraint)}this.built=!0}call(e,t){return V(()=>{if(e.length!==3)throw new D(`ConvLSTM2DCell expects 3 input Tensors (inputs, h, c), got ${e.length}.`);const s=t.training||!1,o=e[0],r=e[1],i=e[2],a=4;0<this.dropout&&this.dropout<1&&this.dropoutMask==null&&(this.dropoutMask=ws({ones:()=>ln(o),rate:this.dropout,training:s,count:a,dropoutFunc:this.dropoutFunc}));const l=this.dropoutMask,c=(K,X,Z)=>!X||!X[Z]?K:A(X[Z],K);let u=c(o,l,0),h=c(o,l,1),d=c(o,l,2),p=c(o,l,3);0<this.recurrentDropout&&this.recurrentDropout<1&&this.recurrentDropoutMask==null&&(this.recurrentDropoutMask=ws({ones:()=>ln(r),rate:this.recurrentDropout,training:s,count:a,dropoutFunc:this.dropoutFunc}));const f=this.recurrentDropoutMask;let m=c(r,f,0),g=c(r,f,1),x=c(r,f,2),b=c(r,f,3);const w=3,[y,C,v,N]=Yt(this.kernel.read(),a,w),[T,S,I,$]=this.useBias?Yt(this.bias.read(),a):[null,null,null,null];u=this.inputConv(u,y,T,this.padding),h=this.inputConv(h,C,S,this.padding),d=this.inputConv(d,v,I,this.padding),p=this.inputConv(p,N,$,this.padding);const[R,O,P,M]=Yt(this.recurrentKernel.read(),a,w);m=this.recurrentConv(m,R),g=this.recurrentConv(g,O),x=this.recurrentConv(x,P),b=this.recurrentConv(b,M);const z=this.recurrentActivation.apply(Q(u,m)),H=this.recurrentActivation.apply(Q(h,g)),U=Q(A(H,i),A(z,this.activation.apply(Q(d,x)))),j=A(this.recurrentActivation.apply(Q(p,b)),this.activation.apply(U));return[j,j,U]})}getConfig(){const e=super.getConfig(),{units:t}=e,s=QE(e,["units"]),o={filters:this.filters,kernelSize:this.kernelSize,padding:this.padding,dataFormat:this.dataFormat,dilationRate:this.dilationRate,strides:this.strides};return Object.assign(Object.assign({},s),o)}inputConv(e,t,s,o){const r=Qs(e,t,this.strides,o||"valid",this.dataFormat==="channelsFirst"?"NCHW":"NHWC",this.dilationRate);return s?In(r,s,this.dataFormat):r}recurrentConv(e,t){return Qs(e,t,1,"same",this.dataFormat==="channelsFirst"?"NCHW":"NHWC")}}Yd.className="ConvLSTM2DCell";Y(Yd);class u0 extends c0{constructor(e){const t=new Yd(e);super(Object.assign(Object.assign({},e),{cell:t}))}static fromConfig(e,t){return new e(t)}}u0.className="ConvLSTM2D";Y(u0);class Zd extends $e{constructor(e){super(e),this.rate=Math.max(Math.min(e.rate,1),0),this.noiseShape=e.noiseShape,this.seed=e.seed,this.supportsMasking=!0}getNoiseShape(e){if(this.noiseShape==null)return this.noiseShape;const t=e.shape,s=[];for(let o=0;o<this.noiseShape.length;++o)s.push(this.noiseShape[o]==null?t[o]:this.noiseShape[o]);return s}call(e,t){return V(()=>{this.invokeCallHook(e,t);const s=me(e);if(0<this.rate&&this.rate<1){const o=t.training==null?!1:t.training,r=this.getNoiseShape(s);return Bi(()=>Jx(s,this.rate,r,this.seed),()=>s,o)}return e})}getConfig(){const e={rate:this.rate,noiseShape:this.noiseShape,seed:this.seed},t=super.getConfig();return Object.assign(e,t),e}dispose(){return super.dispose()}}Zd.className="Dropout";Y(Zd);class h0 extends Zd{constructor(e){super(e),this.inputSpec=[{ndim:3}]}getNoiseShape(e){const t=e.shape;return[t[0],1,t[2]]}}h0.className="SpatialDropout1D";Y(h0);class Jd extends $e{constructor(e){if(super(e),this.activation=null,this.useBias=!0,this.kernel=null,this.bias=null,this.DEFAULT_KERNEL_INITIALIZER="glorotNormal",this.DEFAULT_BIAS_INITIALIZER="zeros",e.batchInputShape==null&&e.inputShape==null&&e.inputDim!=null){let t=null;e.batchSize!=null&&(t=e.batchSize),this.batchInputShape=[t,e.inputDim]}this.units=e.units,ft(this.units,"units"),this.activation=ys(e.activation),e.useBias!=null&&(this.useBias=e.useBias),this.kernelInitializer=Ge(e.kernelInitializer||this.DEFAULT_KERNEL_INITIALIZER),this.biasInitializer=Ge(e.biasInitializer||this.DEFAULT_BIAS_INITIALIZER),this.kernelConstraint=ct(e.kernelConstraint),this.biasConstraint=ct(e.biasConstraint),this.kernelRegularizer=He(e.kernelRegularizer),this.biasRegularizer=He(e.biasRegularizer),this.activityRegularizer=He(e.activityRegularizer),this.supportsMasking=!0,this.inputSpec=[{minNDim:2}]}build(e){e=Ne(e);const t=e[e.length-1];this.kernel==null&&(this.kernel=this.addWeight("kernel",[t,this.units],null,this.kernelInitializer,this.kernelRegularizer,!0,this.kernelConstraint),this.useBias&&(this.bias=this.addWeight("bias",[this.units],null,this.biasInitializer,this.biasRegularizer,!0,this.biasConstraint))),this.inputSpec=[{minNDim:2,axes:{[-1]:t}}],this.built=!0}computeOutputShape(e){e=Ne(e);const t=e.slice();return t[t.length-1]=this.units,t}call(e,t){return V(()=>{this.invokeCallHook(e,t);const s=me(e),o=Hx(this.activation.getClassName());let r;return o!=null?r=Ln(s,this.kernel.read(),o,this.bias?this.bias.read():null):(r=Ln(s,this.kernel.read()),this.bias!=null&&(r=In(r,this.bias.read())),this.activation!=null&&(r=this.activation.apply(r))),r})}getConfig(){const e={units:this.units,activation:bs(this.activation),useBias:this.useBias,kernelInitializer:qe(this.kernelInitializer),biasInitializer:qe(this.biasInitializer),kernelRegularizer:Le(this.kernelRegularizer),biasRegularizer:Le(this.biasRegularizer),activityRegularizer:Le(this.activityRegularizer),kernelConstraint:lt(this.kernelConstraint),biasConstraint:lt(this.biasConstraint)},t=super.getConfig();return Object.assign(e,t),e}}Jd.className="Dense";Y(Jd);class d0 extends $e{constructor(e){e=e||{},super(e),this.inputSpec=[{minNDim:3}],this.dataFormat=e.dataFormat}computeOutputShape(e){e=Ne(e);for(const t of e.slice(1))if(t==null)throw new D(`The shape of the input to "Flatten" is not fully defined (got ${e.slice(1)}). Make sure to pass a complete "input_shape" or "batch_input_shape" argument to the first layer in your model.`);return[e[0],ms(e,1)]}call(e,t){return V(()=>{this.invokeCallHook(e,t);let s=me(e);if(this.dataFormat==="channelsFirst"&&s.rank>1){const o=[0];for(let r=2;r<s.rank;++r)o.push(r);o.push(1),s=Ie(s,o)}return OT(s)})}getConfig(){const e={};this.dataFormat!=null&&(e.dataFormat=this.dataFormat);const t=super.getConfig();return Object.assign(e,t),e}}d0.className="Flatten";Y(d0);class p0 extends $e{constructor(e){super(e),this.supportsMasking=!0,this.activation=ys(e.activation)}call(e,t){return V(()=>{this.invokeCallHook(e,t);const s=me(e);return this.activation.apply(s)})}getConfig(){const e={activation:bs(this.activation)},t=super.getConfig();return Object.assign(e,t),e}}p0.className="Activation";Y(p0);class f0 extends $e{constructor(e){super(e),this.n=e.n,this.inputSpec=[{ndim:2}]}computeOutputShape(e){return[e[0],this.n,e[1]]}call(e,t){return V(()=>(e=me(e),AT(e,this.n)))}getConfig(){const e={n:this.n},t=super.getConfig();return Object.assign(e,t),e}}f0.className="RepeatVector";Y(f0);class m0 extends $e{constructor(e){super(e),this.targetShape=e.targetShape;for(let t=0;t<this.targetShape.length;++t)this.isUnknown(this.targetShape[t])&&(this.targetShape[t]=null)}isUnknown(e){return e<0||e==null}fixUnknownDimension(e,t){const s="Total size of new array must be unchanged.",o=t.slice();let r=1,i=null;for(let l=0;l<o.length;++l){const c=o[l];if(this.isUnknown(c))if(i===null)i=l;else throw new D("Can only specifiy one unknown dimension.");else r*=c}const a=ms(e);if(i!==null){if(r===0||a%r!==0)throw new D(s);o[i]=a/r}else if(a!==r)throw new D(s);return o}computeOutputShape(e){let t=!1;for(let s=0;s<e.length;++s)if(this.isUnknown(e[s])){t=!0;break}return t?e.slice(0,1).concat(this.targetShape):e.slice(0,1).concat(this.fixUnknownDimension(e.slice(1),this.targetShape))}call(e,t){return V(()=>{this.invokeCallHook(e,t);const s=me(e),o=s.shape,r=o.slice(0,1).concat(this.fixUnknownDimension(o.slice(1),this.targetShape));return _(s,r)})}getConfig(){const e={targetShape:this.targetShape},t=super.getConfig();return Object.assign(e,t),e}}m0.className="Reshape";Y(m0);class g0 extends $e{constructor(e){if(super(e),e.dims==null)throw new Error("Required configuration field `dims` is missing during Permute constructor call.");if(!Array.isArray(e.dims))throw new Error(`Permute constructor requires \`dims\` to be an Array, but received ${e.dims} instead.`);const t=Cn(1,e.dims.length+1);if(!Re(e.dims.slice().sort(),t))throw new Error("Invalid permutation `dims`: "+JSON.stringify(e.dims)+" `dims` must contain consecutive integers starting from 1.");this.dims=e.dims,this.dimsIncludingBatch=[0].concat(this.dims),this.inputSpec=[new at({ndim:this.dims.length+1})]}computeOutputShape(e){e=Ne(e);const t=e.slice();return this.dims.forEach((s,o)=>{t[o+1]=e[s]}),t}call(e,t){return Ie(me(e),this.dimsIncludingBatch)}getConfig(){const e={dims:this.dims},t=super.getConfig();return Object.assign(e,t),e}}g0.className="Permute";Y(g0);class x0 extends $e{constructor(e){super(e??{}),this.supportsMasking=!0,e!=null?this.maskValue=e.maskValue==null?0:e.maskValue:this.maskValue=0}computeOutputShape(e){return e}getConfig(){const e=super.getConfig(),t={maskValue:this.maskValue};return Object.assign(t,e),t}computeMask(e,t){const s=me(e);return cu(Ra(s,this.maskValue),-1)}call(e,t){return V(()=>{this.invokeCallHook(e,t);const s=me(e),i=cu(Ra(s,this.maskValue),-1,!0);return A(s,oe(i,s.dtype))})}}x0.className="Masking";Y(x0);class b0 extends $e{constructor(e){if(super(e),this.embeddings=null,this.DEFAULT_EMBEDDINGS_INITIALIZER="randomUniform",e.batchInputShape==null&&e.inputShape==null){let t=null;e.batchSize!=null&&(t=e.batchSize),e.inputLength==null?this.batchInputShape=[t,null]:this.batchInputShape=[t].concat(Ae(e.inputLength))}this.inputDim=e.inputDim,ft(this.inputDim,"inputDim"),this.outputDim=e.outputDim,ft(this.outputDim,"outputDim"),this.embeddingsInitializer=Ge(e.embeddingsInitializer||this.DEFAULT_EMBEDDINGS_INITIALIZER),this.embeddingsRegularizer=He(e.embeddingsRegularizer),this.activityRegularizer=He(e.activityRegularizer),this.embeddingsConstraint=ct(e.embeddingsConstraint),this.maskZero=e.maskZero,this.supportsMasking=e.maskZero,this.inputLength=e.inputLength}build(e){this.embeddings=this.addWeight("embeddings",[this.inputDim,this.outputDim],this.dtype,this.embeddingsInitializer,this.embeddingsRegularizer,!0,this.embeddingsConstraint),this.built=!0}warnOnIncompatibleInputShape(e){}computeMask(e,t){return V(()=>this.maskZero?(e=me(e),Ra(e,ke(e))):null)}computeOutputShape(e){if(e=Ne(e),this.inputLength==null)return[...e,this.outputDim];const t=Ae(this.inputLength);if(t.length!==e.length-1)throw new D(`"inputLength" is ${this.inputLength}, but received input shape has shape ${e}`);{let s=0;for(let o=0;o<t.length;++o){const r=t[o],i=e[o+1];if(r!=null&&i!=null&&r!==i)throw new D(`"inputLength" is ${this.inputLength}, but received input shape has shape ${e}`);r==null&&(t[s]=i),s++}}return[e[0],...t,this.outputDim]}call(e,t){return V(()=>{this.invokeCallHook(e,t);let s=me(e);s.dtype!=="int32"&&(s=_n(s,"int32"));const o=Zx(this.embeddings.read(),_(s,[s.size]));return _(o,Ne(this.computeOutputShape(s.shape)))})}getConfig(){const e={inputDim:this.inputDim,outputDim:this.outputDim,embeddingsInitializer:qe(this.embeddingsInitializer),embeddingsRegularizer:Le(this.embeddingsRegularizer),activityRegularizer:Le(this.activityRegularizer),embeddingsConstraint:lt(this.embeddingsConstraint),maskZero:this.maskZero,inputLength:this.inputLength},t=super.getConfig();return Object.assign(e,t),e}}b0.className="Embedding";Y(b0);class fo extends $e{constructor(e){super(e||{}),this.supportsMasking=!0}mergeFunction(e){throw new be}computeElementwiseOpOutputShape(e,t){if(e==null||t==null)return null;if(e.length<t.length)return this.computeElementwiseOpOutputShape(t,e);if(t.length===0)return e;const s=e.slice(0,e.length-t.length);for(let o=0;o<t.length;++o){const r=e[e.length-t.length+o],i=t[o];if(r==null||i==null||r<0||i<0)s.push(null);else if(r===1)s.push(i);else if(i===1)s.push(r);else{if(r!==i)throw new D("Operands could not be broadcast together with shapes "+JSON.stringify(e)+" "+JSON.stringify(t));s.push(r)}}return s}build(e){if(Array.isArray(e)&&!Array.isArray(e[0])&&(e=[Ne(e)]),e=e,e.length<2)throw new D(`A merge layer should be called on an Array of at least 2 inputs. Got ${e.length} input(s).`);let t=[];for(const r of e)r!=null&&r[0]!==null&&t.push(r[0]);if(t=fs(t),t.length>1)throw new D(`Can not merge tensors with different batch sizes. Got tensors with shapes: ${JSON.stringify(e)}.`);let s=e[0]==null?null:e[0].slice(1);for(let r=1;r<e.length;++r){const i=e[r]==null?null:e[r].slice(1);s=this.computeElementwiseOpOutputShape(s,i)}const o=e.map(r=>r.length);e.indexOf(null)===-1&&fs(o).length===1?this.reshapeRequired=!1:this.reshapeRequired=!0}call(e,t){return V(()=>{if(e=e,this.reshapeRequired){const s=[],o=e.map(r=>r.rank);if(o.indexOf(null)===-1){const r=xs(o);for(let i of e){const a=i.rank;for(let l=0;l<r-a;++l)i=Mi(i,1);s.push(i)}return this.mergeFunction(s)}else{let r=!1;for(const l of e){const c=l.rank;if(c==null){const u=l.shape,h=u[0],d=u.slice(1).concat([h]);let p=_(l,[h].concat(ms(u.slice(1))));p=Ie(p,[1,0]),p=_(p,d),s.push(p),r=!0}else if(c>1){const u=Cn(1,c).concat([0]);s.push(Ie(l,u)),r=!0}else s.push(l)}let i=this.mergeFunction(s);const a=i.rank;if(r){if(a==null){const l=i.shape,c=l.length,u=l[c-1],h=[u].concat(l.slice(0,l.length-1));i=_(Ie(_(i,[-1,u]),[1,0]),h)}else if(a>1){const l=[a-1].concat(Cn(0,a-1));i=Ie(i,l)}}return i}}else return this.mergeFunction(e)})}computeOutputShape(e){e=e;let t;e[0]==null?t=null:t=e[0].slice(1);for(let o=1;o<e.length;++o){const r=e[o]==null?null:e[o].slice(1);t=this.computeElementwiseOpOutputShape(t,r)}let s=[];for(const o of e)o!=null&&o[0]!==null&&s.push(o[0]);return s=fs(s),s.length===1?t=s.concat(t):t=[null].concat(t),t}computeMask(e,t){return V(()=>{if(t==null)return null;if(!Array.isArray(t))throw new D("`mask` should be an Array");if(!Array.isArray(e))throw new D("`inputs` should be an Array");if(t.length!==e.length)throw new D(`The Array 'inputs' and 'mask' are expected to have the same length, but have different lengths (${e.length} vs ${t.length})`);if(t.every(o=>o==null))return null;t=t.map(o=>o==null?o:_t(o,0));let s=t[0];for(let o=1;o<t.length-1;++o)s=Xn(s,t[o]);return s})}}class y0 extends fo{constructor(e){super(e)}mergeFunction(e){return V(()=>{let t=e[0].clone();for(let s=1;s<e.length;++s)t=Q(t,e[s]);return t})}}y0.className="Add";Y(y0);class Qd extends fo{constructor(e){super(e)}mergeFunction(e){return V(()=>{let t=e[0].clone();for(let s=1;s<e.length;++s)t=A(t,e[s]);return t})}}Qd.className="Multiply";Y(Qd);class w0 extends fo{constructor(e){super(e)}mergeFunction(e){return V(()=>{let t=e[0].clone();for(let s=1;s<e.length;++s)t=Q(t,e[s]);return A(1/e.length,t)})}}w0.className="Average";Y(w0);class C0 extends fo{constructor(e){super(e)}mergeFunction(e){return V(()=>{let t=e[0];for(let s=1;s<e.length;++s)t=Ns(t,e[s]);return t})}}C0.className="Maximum";Y(C0);class $0 extends fo{constructor(e){super(e)}mergeFunction(e){return V(()=>{let t=e[0];for(let s=1;s<e.length;++s)t=wr(t,e[s]);return t})}}$0.className="Minimum";Y($0);class ep extends fo{constructor(e){super(e),this.DEFAULT_AXIS=-1,e==null&&(e={}),this.axis=e.axis==null?this.DEFAULT_AXIS:e.axis,this.supportsMasking=!0,this.reshapeRequired=!1}build(e){if(!(Array.isArray(e)&&Array.isArray(e[0]))||e.length===1)throw new D("A `Concatenate` layer should be called on a list of at least 2 inputs");e=e;let t=!0;for(const o of e)if(o!=null){t=!1;break}if(t)return;const s=[];for(let o=0;o<e.length;++o){const r=e[o].slice();r.splice(this.axis,1);let i=!1;for(const a of s)if(Re(a,r)){i=!0;break}i||s.push(r)}if(s.length>1)throw new D("A `Concatenate` layer requires inputs with matching shapes except for the concat axis. Got input shapes: "+JSON.stringify(e))}mergeFunction(e){return V(()=>Dd(e,this.axis))}computeOutputShape(e){if(!(Array.isArray(e)&&Array.isArray(e[0])))throw new D("A `Concatenate` layer should be called on a list of inputs.");const t=e,s=t[0].slice(),o=this.axis<0?s.length+this.axis:this.axis;for(const r of t.slice(1)){if(s[o]==null||r[o]==null){s[o]=null;break}s[o]+=r[o]}return s}computeMask(e,t){if(t==null)return null;if(!Array.isArray(t))throw new D("`mask` should be an array for Concatenate");if(!Array.isArray(e))throw new D("`inputs` should be an array for Concatenate");if(t.length!==e.length)throw new D(`Mismatch in the length of mask (${t.length}) and the legnth of inputs (${e.length})`);return V(()=>{let s=!0;if(t.forEach(i=>{if(i!=null){s=!1;return}}),s)return null;const o=[];for(let i=0;i<e.length;++i)t[i]==null?o.push(oe(ln(e[i]),"bool")):t[i].rank<e[i].rank?o.push(_t(t[i],-1)):o.push(t[i]);const r=Mt(o,this.axis);return Eg(r,-1,!1)})}getConfig(){const e={axis:this.axis},t=super.getConfig();return Object.assign(e,t),e}}ep.className="Concatenate";Y(ep);function ir(n,e){for(;n<0;)n+=e;return n}function eR(n,e,t){if(n.shape.length>3||e.shape.length>3)throw new be("batchDot is not implemented for tensors of 4D or higher rank yet");if(k(n.shape.length>=2,()=>`batchDot requires the rank of x to be >= 2, but got ${n.shape.length}`),k(n.shape.length>=2,()=>`batchDot requires the rank of y to be >= 2, but got ${e.shape.length}`),typeof t=="number"&&(t=[t,t]),n.dtype==="complex64"||e.dtype==="complex64")throw new be("batchDot is not implemented for complex64-type Tensors yet.");const s=n.shape.length,o=e.shape.length;t==null&&(t=[s-1,o-2]);const r=t;return V(()=>{let i;if(s>o){i=s-o;const l=[];for(let c=0;c<i;++c)l.push(1);e=_(e,e.shape.concat(l))}else if(o>s){i=o-s;const l=[];for(let c=0;c<i;++c)l.push(1);n=_(n,n.shape.concat(l))}else i=0;let a;if(n.shape.length===2&&e.shape.length===2)r[0]===r[1]?a=ue(A(n,e),r[0]):a=ue(A(Ie(n,[1,0]),e),r[1]);else{const l=r[0]!==n.shape.length-1,c=r[1]===e.shape.length-1;a=Te(n,e,l,c)}if(i>0){let l;s>o?l=s+o-3:l=s-1;const c=[];for(let u=l;u<l+i;++u)c.push(u);a=Di(a,c)}return a.shape.length===1&&(a=_t(a,1)),a})}class v0 extends fo{constructor(e){super(e),this.axes=e.axes,this.normalize=e.normalize==null?!1:e.normalize,this.supportsMasking=!0,this.reshapeRequired=!1}build(e){k(Array.isArray(e)&&e.length===2&&Array.isArray(e[0])&&Array.isArray(e[1]),()=>"A `Dot` layer should be called on a list of exactly 2 inputs.");const t=e[0],s=e[1];if(t.length>3||s.length>3)throw new be("Dot layer does not support tensors of 4D or higher rank yet.");const o=this.interpretAxes(t,s);if(t[o[0]]!==s[o[1]])throw new D(`Dimension incompatibility: ${t[o[0]]} !== ${s[o[1]]}`)}mergeFunction(e){if(e.length!==2)throw new D(`A \`Dot\` layer must be called on exactly 2 inputs, but received ${e.length} input(s).`);let t=e[0],s=e[1],o;return Array.isArray(this.axes)?o=this.axes.map((r,i)=>ir(r,e[i].shape.length)):o=[ir(this.axes,t.shape.length),ir(this.axes,s.shape.length)],this.normalize&&(t=Pa(t,o[0]),s=Pa(s,o[1])),eR(t,s,o)}interpretAxes(e,t){let s;return Array.isArray(this.axes)?s=this.axes:s=[ir(this.axes,e.length),ir(this.axes,t.length)],s}computeOutputShape(e){k(Array.isArray(e)&&e.length===2&&Array.isArray(e[0])&&Array.isArray(e[1]),()=>"A `Dot` layer should be called on a list of exactly 2 inputs.");const t=e[0].slice(),s=e[1].slice();if(t.length>3||s.length>3)throw new be("Dot layer does not support tensors of 4D or higher rank yet.");const o=this.interpretAxes(t,s);t.splice(o[0],1),s.splice(o[1],1),s.splice(0,1);const r=t.concat(s);return r.length===1&&r.push(1),r}computeMask(e,t){return null}getConfig(){const e={axes:this.axes,normalize:this.normalize},t=super.getConfig();return Object.assign(e,t),e}}v0.className="Dot";Y(v0);class I0 extends $e{constructor(e){super(e),this.supportsMasking=!0,this.stddev=e.stddev}computeOutputShape(e){return e}getConfig(){const e=super.getConfig(),t={stddev:this.stddev};return Object.assign(t,e),t}call(e,t){return V(()=>{this.invokeCallHook(e,t);const s=me(e);return Bi(()=>Q(uc(s.shape,0,this.stddev),s),()=>s,t.training||!1)})}}I0.className="GaussianNoise";Y(I0);class k0 extends $e{constructor(e){super(e),this.supportsMasking=!0,this.rate=e.rate}computeOutputShape(e){return e}getConfig(){const e=super.getConfig(),t={rate:this.rate};return Object.assign(t,e),t}call(e,t){return V(()=>{this.invokeCallHook(e,t);const s=me(e);return this.rate>0&&this.rate<1?Bi(()=>{const r=Math.sqrt(this.rate/(1-this.rate));return A(s,uc(s.shape,1,r))},()=>s,t.training||!1):s})}}k0.className="GaussianDropout";Y(k0);class S0 extends $e{constructor(e){super(e),this.supportsMasking=!0,this.rate=e.rate,this.noiseShape=e.noiseShape}_getNoiseShape(e){return this.noiseShape||me(e).shape}computeOutputShape(e){return e}getConfig(){const e=super.getConfig(),t={rate:this.rate};return Object.assign(t,e),t}call(e,t){return V(()=>{if(this.rate<1&&this.rate>0){const s=this._getNoiseShape(e);return Bi(()=>{const r=me(e),a=-1.6732632423543772*1.0507009873554805;let l=co(Ri(s),this.rate);l=_n(l,"float32");const c=((1-this.rate)*(1+this.rate*a**2))**-.5,u=-c*a*this.rate,h=Q(A(r,l),A(Q(l,-1),a));return Q(A(h,c),u)},()=>me(e),t.training||!1)}return e})}}S0.className="AlphaDropout";Y(S0);function kr(n,e,t,s,o,r=.001){let i;if(n.rank===2)i=T$(n,e,t,s,o,r);else if(n.rank===3)i=R$(n,e,t,s,o,r);else if(n.rank===4)i=A$(n,e,t,s,o,r);else throw new be(`batchNormalization is not implemented for array of rank ${n.rank} yet`);return i}function tR(n,e,t,s,o=.001){return V(()=>{const r=Uh(n,s),i=r.mean,a=r.variance;return[kr(n,i,a,t,e,o),i,a]})}function nR(n,e,t,s,o=.001){return V(()=>{const r=Uh(n,s),i=r.mean,a=r.variance,l=[];for(const f of Cn(0,n.rank))s.indexOf(f)!==-1?l.push(1):l.push(n.shape[f]);const c=_(i,l),u=_(a,l),h=e==null?null:_(e,l),d=t==null?null:_(t,l);return[kr(n,c,u,d,h,o),i,a]})}function sR(n,e,t,s,o=.001){return Re(s.slice().sort(),Cn(0,n.rank-1))?tR(n,e,t,s,o):nR(n,e,t,s,o)}class N0 extends $e{constructor(e){e==null&&(e={}),super(e),this.supportsMasking=!0,this.axis=e.axis==null?-1:e.axis,this.momentum=e.momentum==null?.99:e.momentum,this.epsilon=e.epsilon==null?.001:e.epsilon,this.center=e.center==null?!0:e.center,this.scale=e.scale==null?!0:e.scale,this.betaInitializer=Ge(e.betaInitializer||"zeros"),this.gammaInitializer=Ge(e.gammaInitializer||"ones"),this.movingMeanInitializer=Ge(e.movingMeanInitializer||"zeros"),this.movingVarianceInitializer=Ge(e.movingVarianceInitializer||"ones"),this.betaConstraint=ct(e.betaConstraint),this.gammaConstraint=ct(e.gammaConstraint),this.betaRegularizer=He(e.betaRegularizer),this.gammaRegularizer=He(e.gammaRegularizer)}build(e){e=Ne(e);const t=this.axis>=0?this.axis:this.axis+e.length,s=e[t];if(s==null)throw new D(`Axis ${t} of input tensor should have a defined dimension but the layer received an input with shape ${JSON.stringify(e)}.`);this.inputSpec=[new at({ndim:e.length,axes:{[t]:s}})];const o=[s];this.scale&&(this.gamma=this.addWeight("gamma",o,null,this.gammaInitializer,this.gammaRegularizer,!0,this.gammaConstraint)),this.center&&(this.beta=this.addWeight("beta",o,null,this.betaInitializer,this.betaRegularizer,!0,this.betaConstraint)),this.movingMean=this.addWeight("moving_mean",o,null,this.movingMeanInitializer,null,!1),this.movingVariance=this.addWeight("moving_variance",o,null,this.movingVarianceInitializer,null,!1),this.built=!0}call(e,t){return V(()=>{const s=t.training==null?!1:t.training,o=me(e),r=o.shape,i=r.length,a=Cn(0,i),l=this.axis>=0?this.axis:this.axis+i;a.splice(l,1);const c=oo(1,i);c[l]=r[l];const u=a.slice();u.sort();const h=!Re(u,Cn(0,i).slice(0,i-1)),d=()=>{if(h){const b=_(this.movingMean.read(),c),w=_(this.movingVariance.read(),c),y=this.center?_(this.beta.read(),c):null,C=this.scale?_(this.gamma.read(),c):null;return kr(o,b,w,y,C,this.epsilon)}else return kr(o,this.movingMean.read(),this.movingVariance.read(),this.beta==null?null:this.beta.read(),this.gamma==null?null:this.gamma.read(),this.epsilon)};if(!s)return d();const[p,f,m]=sR(o,this.gamma.read(),this.beta.read(),a,this.epsilon),g=(b,w,y)=>{V(()=>{const C=1-y,v=b.read(),N=A(fe(v,w),C);b.write(fe(v,N))})};return g(this.movingMean,f,this.momentum),g(this.movingVariance,m,this.momentum),p})}getConfig(){const e={axis:this.axis,momentum:this.momentum,epsilon:this.epsilon,center:this.center,scale:this.scale,betaInitializer:qe(this.betaInitializer),gammaInitializer:qe(this.gammaInitializer),movingMeanInitializer:qe(this.movingMeanInitializer),movingVarianceInitializer:qe(this.movingVarianceInitializer),betaRegularizer:Le(this.betaRegularizer),gammaRegularizer:Le(this.gammaRegularizer),betaConstraint:lt(this.betaConstraint),gammaConstraint:lt(this.gammaConstraint)},t=super.getConfig();return Object.assign(e,t),e}}N0.className="BatchNormalization";Y(N0);class T0 extends $e{constructor(e){if(e==null&&(e={}),super(e),this.axis=e.axis==null?-1:e.axis,typeof this.axis=="number"){if(!Number.isInteger(this.axis))throw new Error(`Expected axis to be an integer, but received ${this.axis}`)}else if(Array.isArray(this.axis)){for(const t of this.axis)if(!Number.isInteger(t))throw new Error(`Expected axis to be an array of integers, but received ${JSON.stringify(this.axis)}`)}else throw new Error(`Expected axis to be an integer or an array of integers, but received ${JSON.stringify(this.axis)}`);this.epsilon=e.epsilon==null?.001:e.epsilon,this.center=e.center==null?!0:e.center,this.scale=e.scale==null?!0:e.scale,this.betaInitializer=Ge(e.betaInitializer||"zeros"),this.gammaInitializer=Ge(e.gammaInitializer||"ones"),this.betaRegularizer=He(e.betaRegularizer),this.gammaRegularizer=He(e.gammaRegularizer),this.supportsMasking=!0}build(e){e=Ne(e);const t=e.length;typeof this.axis=="number"&&(this.axis=[this.axis]);for(let r=0;r<this.axis.length;++r)this.axis[r]<0&&(this.axis[r]+=t);for(const r of this.axis)if(r<0||r>=t)throw new Error(`Invalid axis: ${r}`);if(this.axis.length!==fs(this.axis).length)throw new Error(`Found duplicate axes in: ${this.axis}`);const s=this.axis.map(r=>e[r]),o=!0;this.scale?this.gamma=this.addWeight("gamma",s,"float32",this.gammaInitializer,this.gammaRegularizer,o):this.gamma=null,this.center?this.beta=this.addWeight("beta",s,"float32",this.betaInitializer,this.betaRegularizer,o):this.beta=null,this.built=!0}call(e,t){const s=me(e),o=s.shape,r=o.length;return V(()=>{let{mean:a,variance:l}=Uh(s,this.axis,!0);const c=oo(1,r);for(const m of this.axis)c[m]=o[m];const u=m=>m!=null&&m.shape.length!==r?_(m,c):m;let h=this.scale?u(this.gamma.read()):null,d=this.center?u(this.beta.read()):null;const p=[],f=[];for(let m=0;m<r;++m)this.axis.indexOf(m)!==-1?(p.push(o[m]),f.push(1)):(p.push(1),f.push(o[m]));return a=xn(a,p),l=xn(l,p),h!=null&&(h=xn(h,f)),d!=null&&(d=xn(d,f)),kr(s,a,l,d,h,this.epsilon)})}getConfig(){const e={axis:this.axis,epsilon:this.epsilon,center:this.center,scale:this.scale,betaInitializer:qe(this.betaInitializer),gammaInitializer:qe(this.gammaInitializer),betaRegularizer:Le(this.betaRegularizer),gammaRegularizer:Le(this.gammaRegularizer)},t=super.getConfig();return Object.assign(e,t),e}}T0.className="LayerNormalization";Y(T0);function oR(n,e,t){return V(()=>{if(n.rank!==4)throw new D(`temporalPadding expects input tensor to be 4-D, but received a ${n.rank}-D tensor.`);if(e==null&&(e=[[1,1],[1,1]]),e.length!==2||e[0].length!==2||e[1].length!==2)throw new D("spatial2dPadding expects `padding` to be an Array of two Arrays, each of which is an Array of two integers.");if(t==null&&(t=$n()),t!=="channelsLast"&&t!=="channelsFirst")throw new D(`Unknown data format: ${t}. Supported data formats are 'channelsLast' and 'channelsFirst.`);let s;return t==="channelsFirst"?s=[[0,0],[0,0],e[0],e[1]]:s=[[0,0],e[0],e[1],[0,0]],Gh(n,s)})}class E0 extends $e{constructor(e){if(e==null&&(e={}),super(e),this.dataFormat=e.dataFormat==null?$n():e.dataFormat,e.padding==null)this.padding=[[1,1],[1,1]];else if(typeof e.padding=="number")this.padding=[[e.padding,e.padding],[e.padding,e.padding]];else{if(e.padding=e.padding,e.padding.length!==2)throw new D(`ZeroPadding2D expects padding to be a length-2 array, but received a length-${e.padding.length} array.`);let t,s;if(typeof e.padding[0]=="number")t=[e.padding[0],e.padding[0]],s=[e.padding[1],e.padding[1]];else{if(e.padding=e.padding,e.padding[0].length!==2)throw new D(`ZeroPadding2D expects height padding to be a length-2 array, but received a length-${e.padding[0].length} array.`);if(t=e.padding[0],e.padding[1].length!==2)throw new D(`ZeroPadding2D expects width padding to be a length-2 array, but received a length-${e.padding[1].length} array.`);s=e.padding[1]}this.padding=[t,s]}this.inputSpec=[new at({ndim:4})]}computeOutputShape(e){e=Ne(e);let t,s;return this.dataFormat==="channelsFirst"?(e[2]!=null&&e[2]>=0?t=e[2]+this.padding[0][0]+this.padding[0][1]:t=null,e[3]!=null&&e[3]>=0?s=e[3]+this.padding[1][0]+this.padding[1][1]:s=null,[e[0],e[1],t,s]):(e[1]!=null&&e[1]>=0?t=e[1]+this.padding[0][0]+this.padding[0][1]:t=null,e[2]!=null&&e[2]>=0?s=e[2]+this.padding[1][0]+this.padding[1][1]:s=null,[e[0],t,s,e[3]])}call(e,t){return V(()=>oR(me(e),this.padding,this.dataFormat))}getConfig(){const e={padding:this.padding,dataFormat:this.dataFormat},t=super.getConfig();return Object.assign(e,t),e}}E0.className="ZeroPadding2D";Y(E0);function xc(n,e,t,s,o,r){return V(()=>{et(o),qx(r),Qt(s),t==null&&(t=[1,1]),s==null&&(s="valid"),o==null&&(o=$n()),r==null&&(r="max"),n=Hd(n,o);let i;const a=s==="same"?"same":"valid";return r==="max"?i=Wh(n,e,t,a):i=Ah(n,e,t,a),o==="channelsFirst"&&(i=Ie(i,[0,3,1,2])),i})}function R0(n,e,t,s,o,r){return V(()=>{et(o),qx(r),Qt(s),t==null&&(t=[1,1,1]),s==null&&(s="valid"),o==null&&(o=$n()),r==null&&(r="max"),n=Zb(n,o);let i;const a=s==="same"?"same":"valid";return r==="max"?i=gI(n,e,t,a):i=b$(n,e,t,a),o==="channelsFirst"&&(i=Ie(i,[0,4,1,2,3])),i})}class D0 extends $e{constructor(e){if(e.poolSize==null&&(e.poolSize=2),super(e),typeof e.poolSize=="number")this.poolSize=[e.poolSize];else if(Array.isArray(e.poolSize)&&e.poolSize.length===1&&typeof e.poolSize[0]=="number")this.poolSize=e.poolSize;else throw new D(`poolSize for 1D convolutional layer must be a number or an Array of a single number, but received ${JSON.stringify(e.poolSize)}`);if(ft(this.poolSize,"poolSize"),e.strides==null)this.strides=this.poolSize;else if(typeof e.strides=="number")this.strides=[e.strides];else if(Array.isArray(e.strides)&&e.strides.length===1&&typeof e.strides[0]=="number")this.strides=e.strides;else throw new D(`strides for 1D convolutional layer must be a number or an Array of a single number, but received ${JSON.stringify(e.strides)}`);ft(this.strides,"strides"),this.padding=e.padding==null?"valid":e.padding,Qt(this.padding),this.inputSpec=[new at({ndim:3})]}computeOutputShape(e){e=Ne(e);const t=wn(e[1],this.poolSize[0],this.padding,this.strides[0]);return[e[0],t,e[2]]}call(e,t){return V(()=>{this.invokeCallHook(e,t),e=Mi(me(e),2);const s=this.poolingFunction(me(e),[this.poolSize[0],1],[this.strides[0],1],this.padding,"channelsLast");return Di(s,[2])})}getConfig(){const e={poolSize:this.poolSize,padding:this.padding,strides:this.strides},t=super.getConfig();return Object.assign(e,t),e}}class A0 extends D0{constructor(e){super(e)}poolingFunction(e,t,s,o,r){return et(r),Qt(o),xc(e,t,s,o,r,"max")}}A0.className="MaxPooling1D";Y(A0);class F0 extends D0{constructor(e){super(e)}poolingFunction(e,t,s,o,r){return et(r),Qt(o),xc(e,t,s,o,r,"avg")}}F0.className="AveragePooling1D";Y(F0);class O0 extends $e{constructor(e){if(e.poolSize==null&&(e.poolSize=[2,2]),super(e),this.poolSize=Array.isArray(e.poolSize)?e.poolSize:[e.poolSize,e.poolSize],e.strides==null)this.strides=this.poolSize;else if(Array.isArray(e.strides)){if(e.strides.length!==2)throw new D(`If the strides property of a 2D pooling layer is an Array, it is expected to have a length of 2, but received length ${e.strides.length}.`);this.strides=e.strides}else this.strides=[e.strides,e.strides];ft(this.poolSize,"poolSize"),ft(this.strides,"strides"),this.padding=e.padding==null?"valid":e.padding,this.dataFormat=e.dataFormat==null?"channelsLast":e.dataFormat,et(this.dataFormat),Qt(this.padding),this.inputSpec=[new at({ndim:4})]}computeOutputShape(e){e=Ne(e);let t=this.dataFormat==="channelsFirst"?e[2]:e[1],s=this.dataFormat==="channelsFirst"?e[3]:e[2];return t=wn(t,this.poolSize[0],this.padding,this.strides[0]),s=wn(s,this.poolSize[1],this.padding,this.strides[1]),this.dataFormat==="channelsFirst"?[e[0],e[1],t,s]:[e[0],t,s,e[3]]}call(e,t){return V(()=>(this.invokeCallHook(e,t),this.poolingFunction(me(e),this.poolSize,this.strides,this.padding,this.dataFormat)))}getConfig(){const e={poolSize:this.poolSize,padding:this.padding,strides:this.strides,dataFormat:this.dataFormat},t=super.getConfig();return Object.assign(e,t),e}}class _0 extends O0{constructor(e){super(e)}poolingFunction(e,t,s,o,r){return et(r),Qt(o),xc(e,t,s,o,r,"max")}}_0.className="MaxPooling2D";Y(_0);class L0 extends O0{constructor(e){super(e)}poolingFunction(e,t,s,o,r){return et(r),Qt(o),xc(e,t,s,o,r,"avg")}}L0.className="AveragePooling2D";Y(L0);class M0 extends $e{constructor(e){if(e.poolSize==null&&(e.poolSize=[2,2,2]),super(e),this.poolSize=Array.isArray(e.poolSize)?e.poolSize:[e.poolSize,e.poolSize,e.poolSize],e.strides==null)this.strides=this.poolSize;else if(Array.isArray(e.strides)){if(e.strides.length!==3)throw new D(`If the strides property of a 3D pooling layer is an Array, it is expected to have a length of 3, but received length ${e.strides.length}.`);this.strides=e.strides}else this.strides=[e.strides,e.strides,e.strides];ft(this.poolSize,"poolSize"),ft(this.strides,"strides"),this.padding=e.padding==null?"valid":e.padding,this.dataFormat=e.dataFormat==null?"channelsLast":e.dataFormat,et(this.dataFormat),Qt(this.padding),this.inputSpec=[new at({ndim:5})]}computeOutputShape(e){e=Ne(e);let t=this.dataFormat==="channelsFirst"?e[2]:e[1],s=this.dataFormat==="channelsFirst"?e[3]:e[2],o=this.dataFormat==="channelsFirst"?e[4]:e[3];return t=wn(t,this.poolSize[0],this.padding,this.strides[0]),s=wn(s,this.poolSize[1],this.padding,this.strides[1]),o=wn(o,this.poolSize[2],this.padding,this.strides[2]),this.dataFormat==="channelsFirst"?[e[0],e[1],t,s,o]:[e[0],t,s,o,e[4]]}call(e,t){return V(()=>(this.invokeCallHook(e,t),this.poolingFunction(me(e),this.poolSize,this.strides,this.padding,this.dataFormat)))}getConfig(){const e={poolSize:this.poolSize,padding:this.padding,strides:this.strides,dataFormat:this.dataFormat},t=super.getConfig();return Object.assign(e,t),e}}class P0 extends M0{constructor(e){super(e)}poolingFunction(e,t,s,o,r){return et(r),Qt(o),R0(e,t,s,o,r,"max")}}P0.className="MaxPooling3D";Y(P0);class B0 extends M0{constructor(e){super(e)}poolingFunction(e,t,s,o,r){return et(r),Qt(o),R0(e,t,s,o,r,"avg")}}B0.className="AveragePooling3D";Y(B0);class z0 extends $e{constructor(e){super(e),this.inputSpec=[new at({ndim:3})]}computeOutputShape(e){return[e[0],e[2]]}call(e,t){throw new be}}class tp extends z0{constructor(e){super(e||{})}call(e,t){return V(()=>{const s=me(e);return nt(s,1)})}}tp.className="GlobalAveragePooling1D";Y(tp);class V0 extends z0{constructor(e){super(e||{})}call(e,t){return V(()=>{const s=me(e);return yn(s,1)})}}V0.className="GlobalMaxPooling1D";Y(V0);class W0 extends $e{constructor(e){super(e),this.dataFormat=e.dataFormat==null?"channelsLast":e.dataFormat,et(this.dataFormat),this.inputSpec=[new at({ndim:4})]}computeOutputShape(e){return e=e,this.dataFormat==="channelsLast"?[e[0],e[3]]:[e[0],e[1]]}call(e,t){throw new be}getConfig(){const e={dataFormat:this.dataFormat},t=super.getConfig();return Object.assign(e,t),e}}class U0 extends W0{call(e,t){return V(()=>{const s=me(e);return this.dataFormat==="channelsLast"?nt(s,[1,2]):nt(s,[2,3])})}}U0.className="GlobalAveragePooling2D";Y(U0);class G0 extends W0{call(e,t){return V(()=>{const s=me(e);return this.dataFormat==="channelsLast"?yn(s,[1,2]):yn(s,[2,3])})}}G0.className="GlobalMaxPooling2D";Y(G0);class H0 extends $e{constructor(e){super(e),this.layer=e.layer}build(e){this.built=!0}get trainable(){return this.layer!=null?this.layer.trainable:!1}set trainable(e){this.layer!=null&&(this.layer.trainable=e)}get trainableWeights(){return this.layer.trainableWeights}get nonTrainableWeights(){return this.layer.nonTrainableWeights}get updates(){return this.layer._updates}get losses(){return this.layer.losses}getWeights(){return this.layer.getWeights()}setWeights(e){this.layer.setWeights(e)}getConfig(){const e={layer:{className:this.layer.getClassName(),config:this.layer.getConfig()}},t=super.getConfig();return Object.assign(e,t),e}setFastWeightInitDuringBuild(e){super.setFastWeightInitDuringBuild(e),this.layer!=null&&this.layer.setFastWeightInitDuringBuild(e)}static fromConfig(e,t,s={}){const o=t.layer,r=Kn(o,s);delete t.layer;const i={layer:r};return Object.assign(i,t),new e(i)}}class j0 extends H0{constructor(e){super(e),this.supportsMasking=!0}build(e){if(e=Ne(e),e.length<3)throw new D(`TimeDistributed layer expects an input shape >= 3D, but received input shape ${JSON.stringify(e)}`);this.inputSpec=[{shape:e}];const t=[e[0]].concat(e.slice(2));this.layer.built||(this.layer.build(t),this.layer.built=!0),super.build(e)}computeOutputShape(e){e=Ne(e);const t=[e[0]].concat(e.slice(2)),s=this.layer.computeOutputShape(t),o=e[1];return[s[0],o].concat(s.slice(1))}call(e,t){return V(()=>(e=me(e),i0((i,a)=>[me(this.layer.call(i,t)),[]],e,[],!1,null,null,!1,!0)[1]))}}j0.className="TimeDistributed";Y(j0);function rR(n){po(NT,"BidirectionalMergeMode",n)}const iR="concat";class np extends H0{constructor(e){super(e);const t=e.layer.getConfig(),s={};s.className=e.layer.getClassName(),s.config=t,this.forwardLayer=Kn(s),t.goBackwards=t.goBackwards!==!0;const o={};if(o.className=e.layer.getClassName(),o.config=t,this.backwardLayer=Kn(o),this.forwardLayer.name="forward_"+this.forwardLayer.name,this.backwardLayer.name="backward_"+this.backwardLayer.name,this.mergeMode=e.mergeMode===void 0?iR:e.mergeMode,rR(this.mergeMode),e.weights)throw new be("weights support is not implemented for Bidirectional layer yet.");this._stateful=e.layer.stateful,this.returnSequences=e.layer.returnSequences,this.returnState=e.layer.returnState,this.supportsMasking=!0,this._trainable=!0,this.inputSpec=e.layer.inputSpec,this.numConstants=null}get trainable(){return this._trainable}set trainable(e){this._trainable=e,this.forwardLayer!=null&&(this.forwardLayer.trainable=e),this.backwardLayer!=null&&(this.backwardLayer.trainable=e)}getWeights(){return this.forwardLayer.getWeights().concat(this.backwardLayer.getWeights())}setWeights(e){const t=e.length,s=Math.floor(t/2);this.forwardLayer.setWeights(e.slice(0,s)),this.backwardLayer.setWeights(e.slice(s))}computeOutputShape(e){let t=this.forwardLayer.computeOutputShape(e);Array.isArray(t)&&Array.isArray(t[0])||(t=[t]),t=t;let s,o,r;return this.returnState&&(r=t.slice(1)),s=t[0],s=s,this.mergeMode==="concat"?(s[s.length-1]*=2,o=[s]):this.mergeMode==null?o=[s,s.slice()]:o=[s],this.returnState?this.mergeMode==null?o.concat(r).concat(r.slice()):[s].concat(r).concat(r.slice()):Lt(o)}apply(e,t){let s=t==null?null:t.initialState,o=t==null?null:t.constants;t==null&&(t={});const r=r0(e,s,o,this.numConstants);if(e=r.inputs,s=r.initialState,o=r.constants,Array.isArray(e)&&(s=e.slice(1),e=e[0]),(s==null||s.length===0)&&o==null)return super.apply(e,t);const i=[],a=[];if(s!=null){const c=s.length;if(c%2>0)throw new D("When passing `initialState` to a Bidrectional RNN, the state should be an Array containing the states of the underlying RNNs.");t.initialState=s,i.push(...s);const u=s.map(h=>new at({shape:h.shape}));this.forwardLayer.stateSpec=u.slice(0,c/2),this.backwardLayer.stateSpec=u.slice(c/2),a.push(...u)}if(o!=null)throw new be("Support for constants in Bidirectional layers is not implemented yet.");const l=i[0]instanceof zn;for(const c of i)if(c instanceof zn!==l)throw new D("The initial state of a Bidirectional layer cannot be specified as a mix of symbolic and non-symbolic tensors");if(l){const c=[e].concat(i),u=this.inputSpec.concat(a),h=this.inputSpec;this.inputSpec=u;const d=super.apply(c,t);return this.inputSpec=h,d}else return super.apply(e,t)}call(e,t){return V(()=>{const s=t.initialState;let o,r;if(s==null)o=this.forwardLayer.call(e,t),r=this.backwardLayer.call(e,t);else{const l=s.slice(0,s.length/2),c=s.slice(s.length/2);o=this.forwardLayer.call(e,Object.assign(t,{initialState:l})),r=this.backwardLayer.call(e,Object.assign(t,{initialState:c}))}let i;this.returnState&&(Array.isArray(o)&&(i=o.slice(1).concat(r.slice(1))),o=o[0],r=r[0]),this.returnSequences&&(r=to(r,1));let a;return this.mergeMode==="concat"?a=Dd([o,r]):this.mergeMode==="sum"?a=Q(o,r):this.mergeMode==="ave"?a=A(.5,Q(o,r)):this.mergeMode==="mul"?a=A(o,r):this.mergeMode==null&&(a=[o,r]),this.returnState?this.mergeMode==null?a.concat(i):[a].concat(i):a})}resetStates(e){this.forwardLayer.resetStates(),this.backwardLayer.resetStates()}build(e){Hs(this.forwardLayer.name,()=>{this.forwardLayer.build(e)}),Hs(this.backwardLayer.name,()=>{this.backwardLayer.build(e)}),this.built=!0}computeMask(e,t){Array.isArray(t)&&(t=t[0]);let s;if(this.returnSequences?this.mergeMode==null?s=[t,t]:s=t:this.mergeMode==null?s=[null,null]:s=null,this.returnState){const r=this.forwardLayer.states.map(i=>null);return Array.isArray(s)?s.concat(r).concat(r):[s].concat(r).concat(r)}else return s}get trainableWeights(){return this.forwardLayer.trainableWeights.concat(this.backwardLayer.trainableWeights)}get nonTrainableWeights(){return this.forwardLayer.nonTrainableWeights.concat(this.backwardLayer.nonTrainableWeights)}setFastWeightInitDuringBuild(e){super.setFastWeightInitDuringBuild(e),this.forwardLayer!=null&&this.forwardLayer.setFastWeightInitDuringBuild(e),this.backwardLayer!=null&&this.backwardLayer.setFastWeightInitDuringBuild(e)}getConfig(){const e={mergeMode:this.mergeMode},t=super.getConfig();return Object.assign(e,t),e}static fromConfig(e,t){const s=Kn(t.layer);if(delete t.layer,t.numConstants!=null)throw new be("Deserialization of a Bidirectional layer with numConstants present is not supported yet.");const o=t;return o.layer=s,new e(o)}}np.className="Bidirectional";Y(np);class q0 extends $e{constructor(e){super(e),this.scale=e.scale,e.offset?this.offset=e.offset:this.offset=0}getConfig(){const e={scale:this.scale,offset:this.offset},t=super.getConfig();return Object.assign(e,t),e}call(e,t){return V(()=>(e=me(e),e.dtype!=="float32"&&(e=_n(e,"float32")),Q(A(e,this.scale),this.offset)))}}q0.className="Rescaling";Y(q0);const{resizeBilinear:aR,cropAndResize:lR}=qn;class K0 extends $e{constructor(e){super(e),this.height=e.height,this.width=e.width}centerCrop(e,t,s,o,r,i,a,l){return V(()=>{let c,u=!1;const h=t/i,d=s/a,p=(o+t)/i,f=(r+s)/a,m=[h,d,p,f],g=[];e.rank===3?(u=!0,c=Yn([e])):c=e;for(let C=0;C<c.shape[0];C++)g.push(m);const x=yg(g,[g.length,4]),b=Cr(0,g.length,1,"int32"),y=lR(c,x,b,[o,r],"nearest");return _n(u?me(no(y)):y,l)})}upsize(e,t,s,o){return V(()=>{const r=aR(e,[t,s]);return _n(r,o)})}call(e,t){return V(()=>{const s=me(e),o=s.dtype,r=s.shape,i=r[r.length-3],a=r[r.length-2];let l=0;i!==this.height&&(l=Math.floor((i-this.height)/2));let c=0;return a!==this.width&&(c=Math.floor((a-this.width)/2),c===0&&(c=1)),l>=0&&c>=0?this.centerCrop(s,l,c,this.height,this.width,i,a,o):this.upsize(e,this.height,this.width,o)})}getConfig(){const e={height:this.height,width:this.width},t=super.getConfig();return Object.assign(e,t),e}computeOutputShape(e){e=Ne(e);const t=e.length-3,s=e.length-2;return e[t]=this.height,e[s]=this.width,e}}K0.className="CenterCrop";Y(K0);function cR(n,e,t,s){let o=me(n);if(o.dtype!=="int32"&&(o=_n(o,"int32")),e==="int")return o;const r=o.shape;if(o.rank===0&&(o=_t(o,-1)),e==="oneHot"&&o.shape[o.shape.length-1]!==1&&(o=_t(o,-1)),o.rank>2)throw new D(`When outputMode is not int, maximum output rank is 2 Received outputMode ${e} and input shape ${r} which would result in output rank ${o.rank}.`);const i=["multiHot","oneHot"].includes(e),a=o;let l;if(typeof s<"u"&&e==="count"?l=Up(a,s,t,i):l=Up(a,[],t,i),e!=="tfIdf")return l;if(s)return A(l,s);throw new D("When outputMode is 'tfIdf', weights must be provided.")}class X0 extends $e{constructor(e){super(e),this.numTokens=e.numTokens,e.outputMode?this.outputMode=e.outputMode:this.outputMode="multiHot"}getConfig(){const e={numTokens:this.numTokens,outputMode:this.outputMode},t=super.getConfig();return Object.assign(e,t),e}computeOutputShape(e){return e=Ne(e),e==null?[this.numTokens]:this.outputMode==="oneHot"&&e[e.length-1]!==1?(e.push(this.numTokens),e):(e[e.length-1]=this.numTokens,e)}call(e,t){return V(()=>{e=me(e),e.dtype!=="int32"&&(e=_n(e,"int32"));let s;if(typeof t.countWeights<"u"){if(this.outputMode!=="count")throw new D(`countWeights is not used when outputMode !== count.
              Received countWeights=${t.countWeights}`);s=me(t.countWeights)}const o=yn(e),r=Ta(e),i=Jt(this.numTokens,o).bufferSync().get(0),a=co(r,0).bufferSync().get(0);if(!(i&&a))throw new D(`Input values must be between 0 < values <= numTokens with numTokens=${this.numTokens}`);return cR(e,this.outputMode,this.numTokens,s)})}}X0.className="CategoryEncoding";Y(X0);const uR=["bilinear","nearest"],Of=new Set(uR);class Y0 extends $e{constructor(e){if(super(e),this.height=e.height,this.width=e.width,e.interpolation)if(Of.has(e.interpolation))this.interpolation=e.interpolation;else throw new D(`Invalid interpolation parameter: ${e.interpolation} is not implemented`);else this.interpolation="bilinear";this.cropToAspectRatio=!!e.cropToAspectRatio}computeOutputShape(e){e=Ne(e);const t=e[2];return[this.height,this.width,t]}getConfig(){const e={height:this.height,width:this.width,interpolation:this.interpolation,cropToAspectRatio:this.cropToAspectRatio},t=super.getConfig();return Object.assign(e,t),e}call(e,t){return V(()=>{const s=[this.height,this.width];if(this.interpolation==="bilinear")return qn.resizeBilinear(e,s,!this.cropToAspectRatio);if(this.interpolation==="nearest")return qn.resizeNearestNeighbor(e,s,!this.cropToAspectRatio);throw new Error(`Interpolation is ${this.interpolation} but only ${[...Of]} are supported`)})}}Y0.className="Resizing";Y(Y0);class Z0{constructor(e){this.seed=e}next(){if(this.seed!==void 0)return this.seed++}}Z0.className="RandomSeed";class J0 extends $e{constructor(e){super(e),this.randomGenerator=new Z0(e.seed)}getConfig(){const e={seed:this.randomGenerator.seed},t=super.getConfig();return Object.assign(e,t),e}}J0.className="BaseRandomLayer";const hR=["bilinear","nearest"],_f=new Set(hR);class Q0 extends J0{constructor(e){super(e);const{factor:t,interpolation:s="bilinear"}=e;if(this.factor=t,Array.isArray(this.factor)&&this.factor.length===2)this.widthLower=this.factor[0],this.widthUpper=this.factor[1];else if(!Array.isArray(this.factor)&&this.factor>0)this.widthLower=-this.factor,this.widthUpper=this.factor;else throw new D(`Invalid factor: ${this.factor}. Must be positive number or tuple of 2 numbers`);if(this.widthLower<-1||this.widthUpper<-1)throw new D(`factor must have values larger than -1. Got: ${this.factor}`);if(this.widthUpper<this.widthLower)throw new D(`factor cannot have upper bound less than lower bound.
        Got upper bound: ${this.widthUpper}.
        Got lower bound: ${this.widthLower}
      `);if(s)if(_f.has(s))this.interpolation=s;else throw new D(`Invalid interpolation parameter: ${s} is not implemented`)}getConfig(){const e={factor:this.factor,interpolation:this.interpolation},t=super.getConfig();return Object.assign(e,t),e}computeOutputShape(e){e=Ne(e);const t=e[2];return[this.imgHeight,-1,t]}call(e,t){return V(()=>{const s=me(e);this.imgHeight=s.shape[s.shape.length-3];const o=s.shape[s.shape.length-2];this.widthFactor=Ri([1],1+this.widthLower,1+this.widthUpper,"float32",this.randomGenerator.next());let r=this.widthFactor.dataSync()[0]*o;r=Math.round(r);const i=[this.imgHeight,r];switch(this.interpolation){case"bilinear":return qn.resizeBilinear(e,i);case"nearest":return qn.resizeNearestNeighbor(e,i);default:throw new Error(`Interpolation is ${this.interpolation}
          but only ${[..._f]} are supported`)}})}}Q0.className="RandomWidth";Y(Q0);function e1(n){return new Gd(n)}function ya(n){return new Gi(n)}function To(n){return new Jd(n)}function dR(n){return new ep(n)}function t1(n){return new Qd(n)}function n1(n){return new tp(n)}function s1(n){return new Kd(n)}function pR(n){return new np(n)}const fR=W();fR.registerFlag("KEEP_INTERMEDIATE_TENSORS",()=>!1,n=>{n&&console.warn("Keep intermediate tensors is ON. This will print the values of all intermediate tensors during model inference. Not all models support this mode. For details, check e2e/benchmarks/ model_config.js. This significantly impacts performance.")});var Lf;(function(n){n[n.DT_INVALID=0]="DT_INVALID",n[n.DT_FLOAT=1]="DT_FLOAT",n[n.DT_DOUBLE=2]="DT_DOUBLE",n[n.DT_INT32=3]="DT_INT32",n[n.DT_UINT8=4]="DT_UINT8",n[n.DT_INT16=5]="DT_INT16",n[n.DT_INT8=6]="DT_INT8",n[n.DT_STRING=7]="DT_STRING",n[n.DT_COMPLEX64=8]="DT_COMPLEX64",n[n.DT_INT64=9]="DT_INT64",n[n.DT_BOOL=10]="DT_BOOL",n[n.DT_QINT8=11]="DT_QINT8",n[n.DT_QUINT8=12]="DT_QUINT8",n[n.DT_QINT32=13]="DT_QINT32",n[n.DT_BFLOAT16=14]="DT_BFLOAT16",n[n.DT_QINT16=15]="DT_QINT16",n[n.DT_QUINT16=16]="DT_QUINT16",n[n.DT_UINT16=17]="DT_UINT16",n[n.DT_COMPLEX128=18]="DT_COMPLEX128",n[n.DT_HALF=19]="DT_HALF",n[n.DT_RESOURCE=20]="DT_RESOURCE",n[n.DT_VARIANT=21]="DT_VARIANT",n[n.DT_UINT32=22]="DT_UINT32",n[n.DT_UINT64=23]="DT_UINT64",n[n.DT_FLOAT_REF=101]="DT_FLOAT_REF",n[n.DT_DOUBLE_REF=102]="DT_DOUBLE_REF",n[n.DT_INT32_REF=103]="DT_INT32_REF",n[n.DT_UINT8_REF=104]="DT_UINT8_REF",n[n.DT_INT16_REF=105]="DT_INT16_REF",n[n.DT_INT8_REF=106]="DT_INT8_REF",n[n.DT_STRING_REF=107]="DT_STRING_REF",n[n.DT_COMPLEX64_REF=108]="DT_COMPLEX64_REF",n[n.DT_INT64_REF=109]="DT_INT64_REF",n[n.DT_BOOL_REF=110]="DT_BOOL_REF",n[n.DT_QINT8_REF=111]="DT_QINT8_REF",n[n.DT_QUINT8_REF=112]="DT_QUINT8_REF",n[n.DT_QINT32_REF=113]="DT_QINT32_REF",n[n.DT_BFLOAT16_REF=114]="DT_BFLOAT16_REF",n[n.DT_QINT16_REF=115]="DT_QINT16_REF",n[n.DT_QUINT16_REF=116]="DT_QUINT16_REF",n[n.DT_UINT16_REF=117]="DT_UINT16_REF",n[n.DT_COMPLEX128_REF=118]="DT_COMPLEX128_REF",n[n.DT_HALF_REF=119]="DT_HALF_REF",n[n.DT_RESOURCE_REF=120]="DT_RESOURCE_REF",n[n.DT_VARIANT_REF=121]="DT_VARIANT_REF",n[n.DT_UINT32_REF=122]="DT_UINT32_REF",n[n.DT_UINT64_REF=123]="DT_UINT64_REF"})(Lf||(Lf={}));var Mf;(function(n){(function(e){e[e.LEGACY=0]="LEGACY",e[e.V1=1]="V1",e[e.V2=2]="V2"})(n.CheckpointFormatVersion||(n.CheckpointFormatVersion={}))})(Mf||(Mf={}));var Pf;(function(n){n[n.FAIL=0]="FAIL",n[n.SHORTEST=1]="SHORTEST",n[n.LONGEST=2]="LONGEST"})(Pf||(Pf={}));function ie(n,e){Array.isArray(n)||(n=[n]),n.forEach(t=>{t!=null&&k(t.dtype!=="complex64",()=>`${e} does not support complex64 tensors in the CPU backend.`)})}const mR=nx;class bc extends Ou{nextDataId(){return bc.nextDataId++}constructor(){super(),this.blockSize=48,this.firstUse=!0,this.data=new Tm(this,kn())}write(e,t,s){this.firstUse&&(this.firstUse=!1,W().get("IS_NODE")&&Kt(`
============================
Hi, looks like you are running TensorFlow.js in Node.js. To speed things up dramatically, install our node backend, visit https://github.com/tensorflow/tfjs-node for more details. 
============================`));const o={id:this.nextDataId()};return this.data.set(o,{values:e,dtype:s,refCount:1}),o}makeTensorInfo(e,t,s){let o;if(t==="string"&&s!=null&&s.length>0&&Rr(s[0])){const r=s.map(i=>ps(i));o=this.write(r,e,t)}else o=this.write(s,e,t);return{dataId:o,shape:e,dtype:t}}refCount(e){return this.data.has(e)?this.data.get(e).refCount:0}incRef(e){const t=this.data.get(e);t.refCount++}decRef(e){if(this.data.has(e)){const t=this.data.get(e);t.refCount--}}move(e,t,s,o,r){this.data.set(e,{values:t,dtype:o,refCount:r})}numDataIds(){return this.data.numDataIds()}async read(e){return this.readSync(e)}readSync(e){const{dtype:t,complexTensorInfos:s}=this.data.get(e);if(t==="complex64"){const o=this.readSync(s.real.dataId),r=this.readSync(s.imag.dataId);return Zn(o,r)}return Aw(this.data.get(e).values,t)}bufferSync(e){const t=this.readSync(e.dataId);if(e.dtype==="string")try{const s=t.map(o=>gs(o));return we(e.shape,e.dtype,s)}catch{throw new Error("Failed to decode encoded string bytes into utf-8")}return we(e.shape,e.dtype,t)}makeOutput(e,t,s){return kn().makeTensorFromTensorInfo(this.makeTensorInfo(t,s,e),this)}disposeData(e,t=!1){if(this.data.has(e)){if(this.data.get(e).refCount--,!t&&this.data.get(e).refCount>0)return!1;const{complexTensorInfos:s}=this.data.get(e);s!=null&&(this.disposeData(s.real.dataId,!0),this.disposeData(s.imag.dataId,!0)),this.data.delete(e)}return!0}disposeIntermediateTensorInfo(e){this.disposeData(e.dataId)}async time(e){const t=Ot();return e(),{kernelMs:Ot()-t}}memory(){return{unreliable:!0,reasons:["The reported memory is an upper bound. Due to automatic garbage collection, the true allocated memory may be less."]}}where(e){ie([e],"where");const t=this.readSync(e.dataId);return mR(e.shape,t)}dispose(){}floatPrecision(){return 32}epsilon(){return super.epsilon()}}bc.nextDataId=0;function o1(n){const e=new Float32Array(n.length);for(let t=0;t<n.length;++t)e[t]=Math.abs(n[t]);return e}const gR=n=>{const{x:e}=n.inputs,t=n.backend;ie(e,"abs");let s=new Float32Array(q(e.shape));const o=t.data.get(e.dataId).values;return s=o1(o),t.makeOutput(s,e.shape,e.dtype)},xR={kernelName:Ja,backendName:"cpu",kernelFunc:gR};function tt(n){return(e,t,s,o,r)=>{const i=ge(e,t),a=i.length,l=ce(i),c=q(i),u=$t(r,c),h=e.length,d=t.length,p=ce(e),f=ce(t),m=Ao(e,i),g=Ao(t,i);if(m.length+g.length===0)for(let x=0;x<u.length;++x)u[x]=n(s[x%s.length],o[x%o.length]);else for(let x=0;x<u.length;++x){const b=Vo(x,a,l),w=b.slice(-h);m.forEach(N=>w[N]=0);const y=An(w,h,p),C=b.slice(-d);g.forEach(N=>C[N]=0);const v=An(C,d,f);u[x]=n(s[y],o[v])}return[u,i]}}function Wt(n){const{inputs:e,backend:t}=n,{real:s,imag:o}=e,r=t.data.get(s.dataId).values,i=t.data.get(o.dataId).values,a=t.makeTensorInfo(s.shape,"complex64"),l=t.data.get(a.dataId);return l.complexTensorInfos={real:t.makeTensorInfo(s.shape,"float32",r),imag:t.makeTensorInfo(o.shape,"float32",i)},a}const bR={kernelName:Xu,backendName:"cpu",kernelFunc:Wt};function Ua(n,e,t="float32"){if(t==="complex64"){const o=Ua(n,e,"float32"),r=Ua(n,e,"float32");return Wt({inputs:{real:o,imag:r},backend:n})}const s=vt(q(e),t);return n.makeTensorInfo(e,t,s)}function Vn(n){const{inputs:e,backend:t}=n,{x:s}=e;return t.incRef(s.dataId),{dataId:s.dataId,shape:s.shape,dtype:s.dtype}}const yR={kernelName:Zr,backendName:"cpu",kernelFunc:Vn};function ro(n){const{inputs:e,backend:t}=n,{input:s}=e,o=t.data.get(s.dataId).complexTensorInfos.real,r=t.data.get(o.dataId).values;return t.makeTensorInfo(o.shape,o.dtype,r)}const wR={kernelName:yh,backendName:"cpu",kernelFunc:ro};function r1(n,e,t,s){if(s==="int32"){const o=Int32Array.from(n);return[e,"int32",o]}if(s==="bool"){const o=lo([0],t),[r,i]=tt((a,l)=>a!==l?1:0)(e,[],n,o,"bool");return[i,"bool",r]}throw new Error(`Error in Cast: failed to cast ${t} to ${s}`)}function Cs(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{dtype:r}=s;if(r==="complex64"){if(o.dtype==="complex64")return Vn({inputs:{x:o},backend:t});const u=Ua(t,o.shape,o.dtype),h=Cs({inputs:{x:o},backend:t,attrs:{dtype:"float32"}}),d=Wt({inputs:{real:h,imag:u},backend:t});return t.disposeIntermediateTensorInfo(u),t.disposeIntermediateTensorInfo(h),d}if(o.dtype==="complex64"){const u=ro({inputs:{input:o},backend:t}),h=Cs({inputs:{x:u},backend:t,attrs:{dtype:r}});return t.disposeIntermediateTensorInfo(u),h}if(!Rm(o.dtype,r)){const u=Vn({inputs:{x:o},backend:t});return{dataId:u.dataId,shape:u.shape,dtype:r}}const i=t.data.get(o.dataId).values,[a,l,c]=r1(i,o.shape,o.dtype,r);return t.makeTensorInfo(a,l,c)}const CR={kernelName:Pr,backendName:"cpu",kernelFunc:Cs};function ht(n,e,t,s){return t==null?({inputs:o,backend:r})=>{const{a:i,b:a}=o,l=r;ie([i,a],n);const c=l.data.get(i.dataId).values,u=l.data.get(a.dataId).values,h=i.dtype==="string"?Jn(c):c,d=i.dtype==="string"?Jn(u):u,p=s||i.dtype,[f,m]=e(i.shape,a.shape,h,d,p);return l.makeTensorInfo(m,p,f)}:({inputs:o,backend:r})=>{const{a:i,b:a}=o,l=r;if(i.dtype==="complex64"||a.dtype==="complex64"){const c=Cs({inputs:{x:i},backend:l,attrs:{dtype:"complex64"}}),u=l.data.get(c.dataId),h=u.complexTensorInfos.real,d=u.complexTensorInfos.imag,p=l.data.get(h.dataId).values,f=l.data.get(d.dataId).values,m=Cs({inputs:{x:a},backend:l,attrs:{dtype:"complex64"}}),g=l.data.get(m.dataId),x=g.complexTensorInfos.real,b=g.complexTensorInfos.imag,w=l.data.get(x.dataId).values,y=l.data.get(b.dataId).values,[C,v,N]=t(i.shape,a.shape,p,f,w,y),T=l.makeTensorInfo(N,"float32",C),S=l.makeTensorInfo(N,"float32",v),I=Wt({inputs:{real:T,imag:S},backend:l});return l.disposeIntermediateTensorInfo(c),l.disposeIntermediateTensorInfo(m),l.disposeIntermediateTensorInfo(T),l.disposeIntermediateTensorInfo(S),I}else{const c=l.data.get(i.dataId).values,u=l.data.get(a.dataId).values,h=s||i.dtype,[d,p]=e(i.shape,a.shape,c,u,h);return l.makeTensorInfo(p,h,d)}}}function sp(n){return(e,t,s,o,r,i)=>{const a=ge(e,t),l=q(a),c=a.length,u=ce(a),h=$t("float32",l),d=$t("float32",l),p=Ao(e,a),f=Ao(t,a),m=Zn(s,o),g=Zn(r,i),x=e.length,b=ce(e),w=t.length,y=ce(t);if(p.length+f.length===0)for(let C=0;C<h.length;C++){const v=C%m.length,N=C%g.length,T=n(m[v*2],m[v*2+1],g[N*2],g[N*2+1]);h[C]=T.real,d[C]=T.imag}else for(let C=0;C<h.length;C++){const v=Vo(C,c,u),N=v.slice(-x);p.forEach(R=>N[R]=0);const T=An(N,x,b),S=v.slice(-w);f.forEach(R=>S[R]=0);const I=An(S,w,y),$=n(m[T*2],m[T*2+1],g[I*2],g[I*2+1]);h[C]=$.real,d[C]=$.imag}return[h,d,a]}}const i1=tt(((n,e)=>n+e)),$R=sp(((n,e,t,s)=>({real:n+t,imag:e+s}))),_o=ht(Wo,i1,$R),vR={kernelName:Wo,backendName:"cpu",kernelFunc:_o};function op(n,e,t,s,o){const r=q(s),i=vt(o,t);for(let a=0;a<n.length;a++){const l=n[a];if(l<0)throw new Error("Input x must be non-negative!");l>=o||(r>0?i[l]+=e[a]:i[l]+=1)}return i}function a1(n,e,t,s=!1){const o=n.shape[0],r=n.shape[1],i=we([o,t],e.dtype);for(let a=0;a<o;a++)for(let l=0;l<r;l++){const c=n.get(a,l);if(c<0)throw new Error("Input x must be non-negative!");c>=t||(s?i.set(1,a,c):e.size>0?i.set(i.get(a,c)+e.get(a,l),a,c):i.set(i.get(a,c)+1,a,c))}return i}const l1=tt(((n,e)=>n&e)),IR=ht(Ku,l1),kR={kernelName:Ku,backendName:"cpu",kernelFunc:IR};function Wn(n){return(e,t,s)=>{const o=Ye(t,e.length);for(let r=0;r<e.length;++r)o[r]=n(e[r],s);return o}}function Fe(n,e,t){const s=Wn(e);return Ds(n,s,t)}function Ds(n,e,t){return({inputs:s,attrs:o,backend:r})=>{const{x:i}=s;ie(i,n);const a=r,l=a.data.get(i.dataId).values;let c;if(i.dtype==="string"){if(!Array.isArray(l))throw new Error("String tensor's value was not an instance of Array");c=Jn(l)}else c=l;const u=t||i.dtype,h=e(c,u,o);return a.makeTensorInfo(i.shape,u,h)}}const c1=Wn(n=>Math.ceil(n)),SR=Ds(Br,c1),NR={kernelName:Br,backendName:"cpu",kernelFunc:SR};function u1(n,e,t,s){const o=Ye(t,q(e));if(s&&t!=="string"){let r=0;n.forEach(i=>{const a=q(i.shape);o.set(i.vals,r),r+=a})}else{let r=0;n.forEach(i=>{const a=t==="string"?Jn(i.vals):i.vals;let l=0;for(let c=0;c<i.shape[0];++c){const u=c*e[1]+r;for(let h=0;h<i.shape[1];++h)o[u+h]=a[l++]}r+=i.shape[1]})}return o}const h1=tt((n,e)=>n===e?1:0),d1=ht(pl,h1,null,"bool"),TR={kernelName:pl,backendName:"cpu",kernelFunc:d1};const p1=Wn(n=>Math.exp(n)),f1=Ds(jr,p1,"float32"),ER={kernelName:jr,backendName:"cpu",kernelFunc:f1};const m1=Wn(n=>Math.expm1(n)),RR=Ds(qr,m1),DR={kernelName:qr,backendName:"cpu",kernelFunc:RR};const g1=Wn(n=>Math.floor(n)),AR=Ds(Kr,g1),FR={kernelName:Kr,backendName:"cpu",kernelFunc:AR};const x1=tt((n,e)=>Math.floor(n/e)),OR=ht(Xr,x1,null,"int32"),_R={kernelName:Xr,backendName:"cpu",kernelFunc:OR};function b1(n,e,t,s,o,r,i,a,l){const c=we([s,r],t);for(let u=0;u<s;u++){const h=[];let d=0;for(let p=0;p<o;p++){const f=n[u*o+p];d+=f*i[p],h.push(f)}if(d<0||d>=l/r)throw new Error(`Invalid indices: ${h} does not index into ${a}`);for(let p=0;p<r;p++)c.values[u*r+p]=e.get(...e.indexToLoc(d*r+p))}return c}function y1(n,e,t){const s=we(t,n.dtype);for(let o=0;o<s.size;++o){const i=s.indexToLoc(o).slice(),a=i[0],l=i[2],c=e.locToIndex([a,l]);i[2]=e.values[c];const u=n.locToIndex(i);0<=u&&u<n.values.length&&(s.values[o]=n.values[u])}return s}const w1=tt((n,e)=>n>e?1:0),LR=ht(xl,w1,null,"bool"),MR={kernelName:xl,backendName:"cpu",kernelFunc:LR};const C1=tt((n,e)=>n>=e?1:0),PR=ht(Yr,C1,null,"bool"),BR={kernelName:Yr,backendName:"cpu",kernelFunc:PR};const $1=tt((n,e)=>n<e?1:0),zR=ht(yl,$1,null,"bool"),VR={kernelName:yl,backendName:"cpu",kernelFunc:zR};const v1=tt((n,e)=>n<=e?1:0),WR=ht(wl,v1,null,"bool"),UR={kernelName:wl,backendName:"cpu",kernelFunc:WR};function I1(n,e,t){const s=(e-n)/(t-1),o=vt(t,"float32");o[0]=n;for(let r=1;r<o.length;r++)o[r]=o[r-1]+s;return o}const k1=Wn(n=>Math.log(n)),GR=Ds(ti,k1),HR={kernelName:ti,backendName:"cpu",kernelFunc:GR};function S1(n,e,t,s){const o=$t(s,q(t));for(let r=0;r<o.length;++r){const i=r*e;let a=n[i];for(let l=0;l<e;++l){const c=n[i+l];(Number.isNaN(c)||c>a)&&(a=c)}o[r]=a}return o}const N1=tt(((n,e)=>Math.max(n,e))),jR=ht(si,N1),qR={kernelName:si,backendName:"cpu",kernelFunc:jR};const T1=tt(((n,e)=>Math.min(n,e))),KR=ht(oi,T1),XR={kernelName:oi,backendName:"cpu",kernelFunc:KR};const rp=tt(((n,e)=>n*e)),YR=sp(((n,e,t,s)=>({real:n*t-e*s,imag:n*s+e*t}))),yc=ht(ii,rp,YR),ZR={kernelName:ii,backendName:"cpu",kernelFunc:yc};function E1(n,e,t){const s=vs(-1,t);return rp([],e,s,n,t)}function JR(n){const{inputs:e,backend:t}=n,{x:s}=e;ie(s,"neg");const o=t.data.get(s.dataId).values,[r,i]=E1(o,s.shape,s.dtype);return t.makeTensorInfo(i,s.dtype,r)}const QR={kernelName:Dl,backendName:"cpu",kernelFunc:JR};const R1=tt(((n,e)=>n!==e?1:0)),eD=ht(Al,R1,null,"bool"),tD={kernelName:Al,backendName:"cpu",kernelFunc:eD};function ip(n,e,t,s,o){const r=e.length,i=q(e),a=ce(e),l=ce(o),c=$t(t,q(o));for(let u=0;u<i;++u){const h=Vo(u,r,a),d=new Array(h.length);for(let f=0;f<d.length;f++)d[f]=h[s[f]];const p=An(d,r,l);c[p]=n[u]}return c}function Bt(n){const{inputs:e,attrs:t,backend:s}=n,{x:o}=e,{perm:r}=t;ie(o,"transpose");const i=o.shape.length,a=new Array(i);for(let h=0;h<a.length;h++)a[h]=o.shape[r[h]];const l=s.data.get(o.dataId).values,c=ip(l,o.shape,o.dtype,r,a);return{dataId:s.write(c,a,o.dtype),shape:a,dtype:o.dtype}}const nD={kernelName:ko,backendName:"cpu",kernelFunc:Bt};function D1(n,e,t,s){const[o,r]=mt(n,s),i=Gt(e,"int32"),a=vt(q(o),i),l=q(r);for(let c=0;c<a.length;++c){const u=c*l;let h=1;for(let d=0;d<l;++d)h*=t[u+d];a[c]=h}return{outVals:a,outShape:o,outDtype:i}}function sD(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s;ie(o,"prod");const a=o.shape.length,l=Ce(r,o.shape),c=Ke(l,a);let u=l,h=o;const d=[];c!=null&&(h=Bt({inputs:{x:o},backend:t,attrs:{perm:c}}),d.push(h),u=Qe(u.length,a));const p=t.data.get(h.dataId).values,{outVals:f,outShape:m,outDtype:g}=D1(h.shape,h.dtype,p,u);let x=m;return i&&(x=ot(m,l)),d.forEach(b=>t.disposeIntermediateTensorInfo(b)),t.makeTensorInfo(x,g,f)}const oD={kernelName:Pl,backendName:"cpu",kernelFunc:sD};function rD(n,e,t){n.forEach((s,o)=>{if(s<0||s>=t){const r=Vo(o,e.length,ce(e)).join(",");throw new Error(`indices[${r}] = ${s} is not in [0, ${t})`)}})}function iD(n,e){for(let t=0;t<n.length;++t){const s=n[t],o=t===n.length-1?e:n[t+1].length;if(s.length===0)throw new Error("Ragged splits may not be empty");if(s[0]<0)throw new Error("Ragged splits must be non-negative");if(s[s.length-1]>o)throw new Error("Ragged splits must not point past values");for(let r=1;r<s.length;++r)if(s[r-1]>s[r])throw new Error("Ragged splits must be sorted in ascending order")}}function aD(n,e,t,s){const o=[];let r=0;const i=e.length-1+t.length,a=new Array(i).fill(null).map(()=>[0]);iD(t,s);let l=1;for(let c=0;c<e.length-1;++c){l*=e[c];const u=e[c+1];for(let h=1;h<l+1;++h)a[c].push(h*u)}for(let c=0;c<n.length;++c){let u=n[c],h=n[c]+1;for(let d=0;d<t.length;++d){const p=t[d],f=d+e.length-1;if(f>=0){const m=a[f],g=m[m.length-1]-p[u];for(let x=u;x<h;++x)a[f].push(p[x+1]+g)}u=p[u],h=p[h]}h!==u&&(o.push([u,h]),r+=h-u)}return{outSplits:a,valueSlices:o,numValues:r}}function lD(n){const e=[];for(let t=0;t<n.length;++t){const s=n[t].length,o=Ye("int32",s);e.push(o),n[t].forEach((r,i)=>o[i]=r)}return e}function Bf(n,e){const t=n.slice(0,e);for(;t.length<e;)t.push(1);for(let s=e;s<n.length;s++)t[e-1]*=n[s];return t}function cD(n,e,t,s,o,r){const i=Bf(e,2)[1],a=Bf(r,2)[1];let l=0;for(const c of t)for(let u=c[0];u<c[1];++u){for(let h=0;h<s;++h)o[l*a+h]=n[u*i+h];++l}}function uD(n,e,t,s,o){const r=e.slice();r[0]=o;const i=Ye(t,q(r)),a=n.length,l=a===0?0:a/e[0];return cD(n,e,s,l,i,r),[i,r]}function A1(n,e,t,s,o,r,i,a){if(n.length===0)throw new Error("paramsNestedSplits must be non empty");if(e[0].length===0)throw new Error("Split tensors must not be scalars");const l=e[0][0]-1;if(rD(r,i,l),s.length===0)throw new Error("params.rank must be nonzero");const c=s[0],{outSplits:u,valueSlices:h,numValues:d}=aD(r,i,n,c),p=lD(u),f=uD(t,s,o,h,d);return[p,f[0],f[1]]}const zf=2147483647;function F1(n,e,t,s,o,r,i){if(e.length>1)throw new Error("starts must be a scalar or vector");if(o.length>1)throw new Error("limits must be a scalar or vector");if(i.length>1)throw new Error("deltas must be a scalar or vector");const a=e.length===0,l=o.length===0,c=i.length===0,u=[];a||u.push(e[0]),l||u.push(o[0]),c||u.push(i[0]);for(let g=1;g<u.length;++g)if(u[g]!==u[g-1])throw new Error("starts, limits, and deltas must have the same shape");const h=u.length===0?1:u[0],d=Ye("int32",h+1);d[0]=0;for(let g=0;g<h;++g){const x=a?n[0]:n[g],b=l?s[0]:s[g],w=c?r[0]:r[g];if(w===0)throw new Error("Requires delta != 0");let y;if(w>0&&b<x||w<0&&b>x)y=0;else if(y=Math.ceil(Math.abs((b-x)/w)),y>zf)throw new Error(`Requires ((limit - start) / delta) <= ${zf}`);d[g+1]=d[g]+y}const p=d[h],f=Ye(t,p);let m=0;for(let g=0;g<h;++g){const x=d[g+1]-d[g];let b=a?n[0]:n[g];const w=c?r[0]:r[g];for(let y=0;y<x;++y)f[m++]=b,b+=w}return[d,f]}var tn=gn;class Ga{constructor(e,t,s,o,r,i,a,l,c,u){this.shape=e,this.shapeShape=t,this.values=s,this.valuesShape=o,this.valuesDType=r,this.defaultValue=i,this.defaultValueShape=a,this.rowPartitionValues=l,this.rowPartitionValuesShapes=c,this.rowPartitionTypes=yx(u),this.raggedRank=wx(this.rowPartitionTypes)}getRowPartitionTypeByDimension(e){return this.rowPartitionTypes[0]===tn.FIRST_DIM_SIZE?this.rowPartitionTypes[e+1]:this.rowPartitionTypes[e]}getRowPartitionTensor(e){return this.rowPartitionTypes[0]===tn.FIRST_DIM_SIZE?this.rowPartitionValues[e+1]:this.rowPartitionValues[e]}getMaxWidth(e){const t=this.getRowPartitionTensor(e-1);switch(this.getRowPartitionTypeByDimension(e-1)){case tn.VALUE_ROWIDS:return Ga.getMaxWidthValueRowID(t);case tn.ROW_SPLITS:return Ga.getMaxWidthRowSplit(t);default:throw new Error(`Cannot handle partition type ${tn[this.getRowPartitionTypeByDimension(e-1)]}`)}}static getMaxWidthRowSplit(e){const t=e.length;if(t===0||t===1)return 0;let s=0;for(let o=0;o<t-1;++o){const r=e[o+1]-e[o];r>s&&(s=r)}return s}static getMaxWidthValueRowID(e){const t=e.length;if(t===0)return 0;let s=0,o=e[0],r=0;for(let i=1;i<t;++i){const a=e[i];a!==o&&(o=a,r=Math.max(i-s,r),s=i)}return Math.max(t-s,r)}tensorShapeFromTensor(e,t,s=!0){if(t.length===0){if(e[0]===-1)return[];throw new Error("The only valid scalar shape tensor is the fully unknown shape specified as -1.")}return Wf(e,s)}calculateOutputSize(e){const t=this.valuesShape,s=this.defaultValueShape;Cx(s,t);const o=this.tensorShapeFromTensor(this.shape,this.shapeShape),i=bx(this.raggedRank,o,t);i[0]<0&&(i[0]=e);for(let a=1;a<=this.raggedRank;++a)i[a]<0&&(i[a]=this.getMaxWidth(a));return i}calculateFirstParentOutputIndex(e,t,s){const o=Math.min(e,s),r=[];let i=0;for(let a=0;a<o;++a,i+=t)r.push(i);for(let a=o;a<e;++a)r.push(-1);return k(r.length===e,()=>"Final length of result must be equal to firstDimension."),r}calculateOutputIndexRowSplit(e,t,s,o){const r=e.length,i=[];for(let a=0;a<r-1;++a){const l=e[a+1]-e[a];let c=Math.min(o,l),u=t[a];u===-1&&(c=0);for(let h=0;h<c;++h)i.push(u),u+=s;for(let h=0;h<l-c;++h)i.push(-1)}if(r>0&&i.length!==e[r-1])throw new Error("Invalid row split size.");return i}calculateOutputIndexValueRowID(e,t,s,o){const r=e.length,i=[];if(r===0)return[];let a=0,l=e[0];if(l>=t.length)throw new Error(`Got currentValueRowId=${l}, which is not less than ${t.length}`);let c=t[l];i.push(c);for(let u=1;u<r;++u){const h=e[u];if(h===l)c>=0&&(++a,a<o?c+=s:c=-1);else{if(a=0,l=h,h>=t.length)throw new Error(`Got nextValueRowId=${h} which is not less than ${t.length}`);c=t[h]}i.push(c)}if(i.length!==e.length)throw new Error("Invalid row ids.");return i}calculateOutputIndex(e,t,s,o){const r=this.getRowPartitionTensor(e),i=this.getRowPartitionTypeByDimension(e);switch(i){case tn.VALUE_ROWIDS:return this.calculateOutputIndexValueRowID(r,t,s,o);case tn.ROW_SPLITS:if(r.length-1>t.length)throw new Error(`Row partition size is greater than output size: ${r.length-1} > ${t.length}`);return this.calculateOutputIndexRowSplit(r,t,s,o);default:throw new Error(`Unsupported partition type: ${tn[i]}`)}}getFirstDimensionSize(){const e=this.rowPartitionValues[0];if(this.rowPartitionTypes.length===0)throw new Error("No row_partition_types given.");const t=this.rowPartitionTypes[0];switch(t){case tn.FIRST_DIM_SIZE:return e[0];case tn.VALUE_ROWIDS:throw new Error("Cannot handle VALUE_ROWIDS in first dimension.");case tn.ROW_SPLITS:return this.rowPartitionValuesShapes[0][0]-1;default:throw new Error(`Cannot handle type ${tn[t]}`)}}compute(){if(this.rowPartitionValues[0].length<=0)throw new Error("Invalid first partition input. Tensor requires at least one element.");const t=this.getFirstDimensionSize(),s=this.calculateOutputSize(t),o=new Array(this.raggedRank+1);o[o.length-1]=1;for(let l=o.length-2;l>=0;--l)o[l]=o[l+1]*s[l+1];const r=Wf(s,!1),i=Ye(this.valuesDType,q(r));if(o[0]*s[0]>0){let l=this.calculateFirstParentOutputIndex(t,o[0],s[0]);for(let c=1;c<=this.raggedRank;++c)l=this.calculateOutputIndex(c-1,l,o[c],s[c]);this.setOutput(this.raggedRank,l,i,r)}return[r,i]}setOutput(e,t,s,o){if(s.length===0)return;const r=this.values,i=s;let a=o.slice();a=a.slice(e+1);const l=q(a),c=t.length;let u=this.defaultValue;if(u.length!==l&&u.length!==1){const f=this.defaultValueShape;V(()=>{const m=_(u,f);u=pr(m,a).dataSync()})}let h=0,d=0,p=0;for(let f=0;f<=c;++f){let m=f<c?t[f]:-1;if(m===p){++p;continue}if(d<p){const g=r.subarray(h*l),x=i.subarray(d*l),b=(p-d)*l;Vf(x,g,b)}if(f>=c){const g=s.length;m=Math.floor(g/l)}if(m>p)if(this.defaultValue.length===1)i.subarray(p*l,m*l).fill(this.defaultValue[0]),p=m;else for(;m>p;){const g=i.slice(p*l);Vf(g,u,l),++p}m<0?(h=f+1,d=p):(h=f,d=p,p=d+1)}}}function Vf(n,e,t){for(let s=0;s<t;s++)n[s]=e[s]}function Wf(n,e){const t=[];for(let s of n){if(s<0){if(!e)throw new Error(`Dimension ${s} must be >= 0`);if(s<-1)throw new Error(`Dimension ${s} must be >= -1`);s=-1}t.push(s)}return t}function O1(n,e,t,s,o,r,i,a,l,c){return new Ga(n,e,t,s,o,r,i,a,l,c).compute()}function _1(n,e,t,s){const o=n===e,r=n<e&&t<0,i=e<n&&t>1;if(o||r||i)return vt(0,s);const a=Math.abs(Math.ceil((e-n)/t)),l=vt(a,s);e<n&&t===1&&(t=-1),l[0]=n;for(let c=1;c<l.length;c++)l[c]=l[c-1]+t;return l}const L1=Wn(n=>1/Math.sqrt(n)),hD=Ds(di,L1),dD={kernelName:di,backendName:"cpu",kernelFunc:hD};function Us(n,e,t,s,o,r,i,a,l,c){const u=[s/o,o],h=n.values,d=e.values;if(s===0)return we(t,e.dtype);const p=l instanceof bt?l:we(u,e.dtype);typeof l=="string"||typeof l=="number"?p.values.fill(l):typeof l=="boolean"&&p.values.fill(+l);for(let f=0;f<r;f++){const m=[];let g=0;for(let x=0;x<i;x++){const b=h[f*i+x];m.push(b),g+=b*a[x]}if(g<0||g>=s/o)throw new Error(`Invalid indices: ${m} does not index into ${t}`);for(let x=0;x<o;x++)c?p.values[g*o+x]+=d[f*o+x]:p.values[g*o+x]=e.rank===0?d[0]:d[f*o+x]}return p}const pD=Wn(n=>1/(1+Math.exp(-n))),M1=Fe(xi,n=>1/(1+Math.exp(-n))),fD={kernelName:xi,backendName:"cpu",kernelFunc:M1};function P1(n,e,t,s,o){const r=fx(s,e,t),i=q(t),a=ce(s);if(r){const h=mx(e,a);return o==="string"?n.slice(h,h+i):n.subarray(h,h+i)}const l=o==="string"?Jn(n):n,c=we(s,o,l),u=we(t,o);for(let h=0;h<u.size;++h){const d=u.indexToLoc(h),p=d.map((f,m)=>f+e[m]);u.set(c.get(...p),...d)}return o==="string"?zx(u.values):u.values}function io(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{begin:r,size:i}=s;ie(o,"slice");const[a,l]=cd(o,r,i);dx(o,a,l);const c=t.data.get(o.dataId).values,u=P1(c,a,l,o.shape,o.dtype);return t.makeTensorInfo(l,o.dtype,u)}const mD={kernelName:Gl,backendName:"cpu",kernelFunc:io};function B1(n,e,t,s,o,r,i){const a=e[0],l=r[0],c=new Array(l),u=new Array(a),h=e[1];if(l===0){if(a!==0)throw new Error(Tx(a));const g=Ye(t,0),x=Ye(o,0);return[g,[0,h],x,c,u]}let d=!0,p=0;const f=new Array(l).fill(0);for(let g=0;g<a;++g){const x=n[g*h];if(x<0)throw new Error(Ex(g,x));if(x>=l)throw new Error(Rx(g,x,l));++f[x],d=d&&x>=p,p=x}let m=!0;for(let g=0;g<l;++g){const x=f[g]===0;c[g]=x,m=m&&!x,f[g]=Math.max(f[g],1),g>0&&(f[g]+=f[g-1])}if(m&&d){const g=n,x=s;for(let b=0;b<a;++b)u[b]=b;return[g,[a,h],x,c,u]}else{const g=f[l-1],x=Ye(t,g*h),b=Ye(o,g),w=new Array(l).fill(0);for(let y=0;y<a;++y){const C=n[y*h],v=w[C],N=(C===0?0:f[C-1])+v;w[C]++;for(let T=0;T<h;++T)x[N*h+T]=n[y*h+T];b[N]=s[y],u[y]=N}for(let y=0;y<l;++y)if(w[y]===0){const v=y===0?0:f[y-1];x[v*h+0]=y;for(let N=1;N<h;++N)x[v*h+N]=0;b[v]=i}return[x,[g,h],b,c,u]}}function z1(n,e,t,s,o){const r=q(s),i=e[0],a=o.length,l=[];let c=1,u=-1;for(let g=0;g<a;++g){const x=o[g];if(x===-1){if(u!==-1)throw new Error(Dx(u,g));u=g,l.push(1)}else{if(x<0)throw new Error(Ax(g,x));c*=x,l.push(x)}}if(u!==-1){if(c<=0)throw new Error(Fx());const g=Math.trunc(r/c);if(c*g!==r)throw new Error(Ox(s,l));l[u]=g}if(q(l)!==r)throw new Error(_x(s,l));const d=s.length,p=[];if(d>0){p[d-1]=1;for(let g=d-2;g>=0;--g)p[g]=p[g+1]*s[g+1]}const f=[];if(a>0){f[a-1]=1;for(let g=a-2;g>=0;--g)f[g]=f[g+1]*l[g+1]}const m=Ye(t,i*a);for(let g=0;g<i;++g){let x=0;for(let b=0;b<d;++b)x+=n[g*d+b]*p[b];for(let b=0;b<a;++b)m[g*a+b]=Math.trunc(x/f[b]),x%=f[b]}return[m,[i,a],l]}function ap(n,e,t,s,o,r=!1,i=0){const a=s.length,l=[e[0],n.length/e[0]],c=l[1],h=a>0?o[a-1]+1:0;if(h<0)throw new Error(fu());const d=e.slice();d[0]=h;const p=d.reduce((w,y)=>w*y,1),f=Ye(t,p);if(a===0)return h>0&&f.fill(i),[f,d];if(h<=0)throw new Error(fu());let m=0,g=1,x=0,b=o[m];for(;;){let w=0;if(g<a){if(w=o[g],b===w){++g;continue}if(b>=w)throw new Error(Lx())}if(b<0||b>=h)throw new Error(Mx(b,h));b>x&&f.fill(i,x*c,b*c);for(let y=m;y<g;++y){const C=s[y];if(C<0||C>=l[0])throw new Error(Px(y,s[y],l[0]));for(let v=0;v<c;v++)f[b*c+v]+=n[C*c+v]}if(r)for(let y=0;y<c;y++)f[b*c+y]/=g-m;if(m=g,++g,x=b+1,b=w,g>a)break}return x<h&&f.fill(i,x*c,h*c),[f,d]}const gD=Wn(n=>Math.sqrt(n)),xD=Fe(yi,n=>Math.sqrt(n)),bD={kernelName:yi,backendName:"cpu",kernelFunc:xD};const V1=tt(((n,e)=>{const t=n-e;return t*t})),yD=ht(wi,V1),wD={kernelName:wi,backendName:"cpu",kernelFunc:yD};const W1=Wn((n,e)=>{const{pattern:t,replaceGlobal:s,rewrite:o}=e;return n.replace(new RegExp(t,s?"g":""),o)}),CD=Ds(vh,W1),$D={kernelName:vh,backendName:"cpu",kernelFunc:CD};function U1(n,e,t,s){const o=we(n,e.dtype);for(let r=0;r<o.size;r++){const i=o.indexToLoc(r),a=new Array(i.length);for(let l=0;l<a.length;l++)a[l]=i[l]*t[l]+s[l];o.set(e.get(...a),...i)}return o}class vD{constructor(e,t,s,o,r,i){this.separator=ps(e),this.nGramWidths=t,this.leftPad=ps(s),this.rightPad=ps(o),this.padWidth=r,this.preserveShort=i}getPadWidth(e){return Math.min(this.padWidth<0?e-1:this.padWidth,e-1)}getNumNGrams(e,t){const s=this.getPadWidth(t);return Math.max(0,e+2*s-t+1)}createNGrams(e,t,s,o,r,i){for(let a=0;a<r;++a){const l=this.getPadWidth(i),c=Math.max(0,l-a),u=Math.max(0,l-(r-(a+1))),h=i-(c+u),d=t+(c>0?0:a-l);let p=0;p+=c*this.leftPad.length;for(let b=0;b<h;++b)p+=e[d+b].length;p+=u*this.rightPad.length;const f=c+u+h-1;p+=f*this.separator.length,s[o+a]=new Uint8Array(p);const m=s[o+a];let g=0;const x=b=>b.forEach(w=>m[g++]=w);for(let b=0;b<c;++b)x(this.leftPad),x(this.separator);for(let b=0;b<h-1;++b)x(e[d+b]),x(this.separator);if(h>0){x(e[d+h-1]);for(let b=0;b<u;++b)x(this.separator),x(this.rightPad)}else{for(let b=0;b<u-1;++b)x(this.rightPad),x(this.separator);x(this.rightPad)}}}compute(e,t){const s=e.length,o=t.length;if(o>0){let l=t[0];if(l!==0)throw new Error(`First split value must be 0, got ${l}`);for(let c=1;c<o;++c){let u=t[c]>=l;if(u=u&&t[c]<=s,!u)throw new Error(`Invalid split value ${t[c]}, must be in [${l}, ${s}]`);l=t[c]}if(l!==s)throw new Error(`Last split value must be data size. Expected ${s}, got ${l}`)}const r=o-1,i=Ye("int32",o);if(s===0||o===0){const l=new Array(s);for(let c=0;c<=r;++c)i[c]=0;return[l,i]}i[0]=0;for(let l=1;l<=r;++l){const c=t[l]-t[l-1];let u=0;this.nGramWidths.forEach(h=>{u+=this.getNumNGrams(c,h)}),this.preserveShort&&c>0&&u===0&&(u=1),i[l]=i[l-1]+u}const a=new Array(i[r]);for(let l=0;l<r;++l){const c=t[l];let u=i[l];if(this.nGramWidths.forEach(h=>{const d=t[l+1]-t[l],p=this.getNumNGrams(d,h);this.createNGrams(e,c,a,u,p,h),u+=p}),this.preserveShort&&u===i[l]){const h=t[l+1]-t[l];if(h===0)continue;const d=h+2*this.padWidth;this.createNGrams(e,c,a,u,1,d)}}return[a,i]}}function G1(n,e,t,s,o,r,i,a){return new vD(t,s,o,r,i,a).compute(n,e)}function ID(n,e,t,s){if(!n.length)return;if(e.length===0){for(let r=0;r<n.length;++r)s.push(n.subarray(r,r+1));return}if(e.length===1){const r=e[0];let i=n.indexOf(r);for(;i!==-1;){const a=n.subarray(0,i);(!t||a.length!==0)&&s.push(a),n=n.subarray(i+1),i=n.indexOf(r)}(!t||n.length!==0)&&s.push(n);return}let o=0;for(let r=0;r<n.length+1;r++)if(r===n.length||e.indexOf(n[r])!==-1){const i=n.subarray(o,r);(!t||i.length!==0)&&s.push(i),o=r+1}}function H1(n,e,t){const s=n.length,o=[];let r=0,i=0;const a=new Array(s);for(let d=0;d<s;++d){const p=o.length;ID(n[d],e,t,o);const f=o.length-p;a[d]=f,r+=f,i=Math.max(i,f)}const l=Ye("int32",r*2),c=new Array(r),u=[s,i];let h=0;for(let d=0;d<s;++d)for(let p=0;p<a[d];++p)l[h*2]=d,l[h*2+1]=p,c[h]=o[h],++h;return[l,c,u]}function j1(n,e){const t=Ye("int32",n.length);for(let s=0;s<n.length;++s)t[s]=Yw(n[s]).modulo(e).getLowBitsUnsigned();return t}const q1=tt(((n,e)=>n-e)),kD=sp(((n,e,t,s)=>({real:n-t,imag:e-s}))),lp=ht(Ci,q1,kD),SD={kernelName:Ci,backendName:"cpu",kernelFunc:lp};function K1(n,e){const t=new Array(n.rank);for(let o=0;o<t.length;o++)t[o]=n.shape[o]*e[o];const s=we(t,n.dtype);for(let o=0;o<s.values.length;++o){const r=s.indexToLoc(o),i=new Array(n.rank);for(let l=0;l<i.length;l++)i[l]=r[l]%n.shape[l];const a=n.locToIndex(i);s.values[o]=n.values[a]}return s}const ur=(n,e)=>{const t=e.value-n.value;return t===0?n.index-e.index:t};function X1(n,e,t=0,s=n.length-1){for(;s>t;){if(s-t>600){const a=s-t+1,l=e-t+1,c=Math.log(a),u=.5*Math.exp(2*c/3),h=.5*Math.sqrt(c*u*(a-u)/a)*Math.sign(l-a/2),d=Math.max(t,Math.floor(e-l*u/a+h)),p=Math.min(s,Math.floor(e+(a-l)*u/a+h));X1(n,e,d,p)}const o=n[e];let r=t,i=s;for(Co(n,t,e),ur(n[s],o)>0&&Co(n,t,s);r<i;){for(Co(n,r,i),r++,i--;ur(n[r],o)<0;)r=r+1;for(;ur(n[i],o)>0;)i=i-1}ur(n[t],o)===0?Co(n,t,i):(i=i+1,Co(n,i,s)),i<=e&&(t=i+1),e<=i&&(s=i-1)}}function Y1(n,e,t,s,o){const r=e[e.length-1],[i,a]=[n.length/r,r],l=$t(t,i*s),c=$t("int32",i*s);for(let h=0;h<i;h++){const d=h*a,p=n.subarray(d,d+a);let f=new Array(p.length);p.forEach((b,w)=>f[w]={value:b,index:w}),s<f.length&&(X1(f,s),f=f.slice(0,s)),o&&f.sort(ur);const m=h*s,g=l.subarray(m,m+s),x=c.subarray(m,m+s);for(let b=0;b<s;b++)g[b]=f[b].value,x[b]=f[b].index}const u=e.slice();return u[u.length-1]=s,[we(u,t,l),we(u,"int32",c)]}function Z1(n,e,t,s){const o=Ce(e,t)[0],r=[1,t[0],1];for(let f=0;f<o;f++)r[0]*=t[f];r[1]=t[o];for(let f=o+1;f<t.length;f++)r[2]*=t[f];const i=new Map,a=new Int32Array(t[o]),l=new bt(r,s,n),c=[],u=r[0]===1&&r[2]===1;for(let f=0;f<t[o];f++){let m;if(u)m=n[f].toString();else{const x=[];for(let b=0;b<r[0];b++)for(let w=0;w<r[2];w++)x.push(l.get(b,f,w));m=x.join(",")}const g=i.get(m);if(g!=null)a[f]=g;else{const x=i.size;i.set(m,x),a[f]=x,c.push(f)}}const h=r.slice();h[1]=i.size;const d=new bt(h,s);c.forEach((f,m)=>{for(let g=0;g<r[0];g++)for(let x=0;x<r[2];x++)d.set(l.get(g,f,x),g,m,x)});const p=t.slice();return p[o]=h[1],{outputValues:d.values,outputShape:p,indices:a}}const ND=Object.freeze(Object.defineProperty({__proto__:null,addImpl:i1,bincountImpl:op,bincountReduceImpl:a1,bitwiseAndImpl:l1,castImpl:r1,ceilImpl:c1,concatImpl:u1,equalImpl:h1,expImpl:p1,expm1Impl:m1,floorDivImpl:x1,floorImpl:g1,gatherNdImpl:b1,gatherV2Impl:y1,greaterEqualImpl:C1,greaterImpl:w1,lessEqualImpl:v1,lessImpl:$1,linSpaceImpl:I1,logImpl:k1,maxImpl:S1,maximumImpl:N1,minimumImpl:T1,multiplyImpl:rp,negImpl:E1,notEqualImpl:R1,prodImpl:D1,raggedGatherImpl:A1,raggedRangeImpl:F1,raggedTensorToTensorImpl:O1,rangeImpl:_1,rsqrtImpl:L1,scatterImpl:Us,sigmoidImpl:pD,simpleAbsImpl:o1,sliceImpl:P1,sparseFillEmptyRowsImpl:B1,sparseReshapeImpl:z1,sparseSegmentReductionImpl:ap,sqrtImpl:gD,squaredDifferenceImpl:V1,staticRegexReplaceImpl:W1,stridedSliceImpl:U1,stringNGramsImpl:G1,stringSplitImpl:H1,stringToHashBucketFastImpl:j1,subImpl:q1,tileImpl:K1,topKImpl:Y1,transposeImpl:ip,uniqueImpl:Z1},Symbol.toStringTag,{value:"Module"}));wg("cpu",()=>new bc,1);const J1=Fe(Gr,n=>n>=0?n:Math.exp(n)-1),TD={kernelName:Gr,backendName:"cpu",kernelFunc:J1};function Q1(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{alpha:r}=s;ie([o],"leakyRelu");const i=q(o.shape),a=t.data.get(o.dataId).values,l=$t("float32",i);for(let c=0;c<a.length;c++)l[c]=a[c]<0?r*a[c]:a[c];return t.makeTensorInfo(o.shape,"float32",l)}const ED={kernelName:bl,backendName:"cpu",kernelFunc:Q1};const RD=tt((n,e)=>n<0?e*n:n);function ey(n){const{inputs:e,backend:t}=n,{x:s,alpha:o}=e;ie([s,o],"prelu");const r=t.data.get(s.dataId).values,i=t.data.get(o.dataId).values,[a,l]=RD(s.shape,o.shape,r,i,"float32");return t.makeTensorInfo(l,"float32",a)}const DD={kernelName:Ml,backendName:"cpu",kernelFunc:ey};const ty=Fe(ci,n=>Math.max(0,n)),AD={kernelName:ci,backendName:"cpu",kernelFunc:ty};const ny=Fe(ui,n=>Math.min(Math.max(0,n),6)),FD={kernelName:ui,backendName:"cpu",kernelFunc:ny};function Ha(n,e,t,s,o){if(t==="linear")return Vn({inputs:{x:e},backend:n});if(t==="relu")return ty({inputs:{x:e},backend:n});if(t==="elu")return J1({inputs:{x:e},backend:n});if(t==="relu6")return ny({inputs:{x:e},backend:n});if(t==="prelu")return ey({inputs:{x:e,alpha:s},backend:n});if(t==="leakyrelu")return Q1({inputs:{x:e},backend:n,attrs:{alpha:o}});if(t==="sigmoid")return M1({inputs:{x:e},backend:n});throw new Error(`Activation ${t} has not been implemented for the CPU backend.`)}function Ve(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{shape:r}=s,i=q(o.shape),a=Em(r,i),l=q(a);k(i===l,()=>`The new shape (${a}) has ${l} elements and the old shape (${o.shape}) has ${i} elements. The new shape and old shape must have the same number of elements.`),t.incRef(o.dataId);const c=t.data.get(o.dataId);if(c.complexTensorInfos!=null){const u=c.complexTensorInfos.real,h=c.complexTensorInfos.imag;u.shape=a,h.shape=a}return{dataId:o.dataId,shape:a,dtype:o.dtype}}const OD={kernelName:Bl,backendName:"cpu",kernelFunc:Ve};function sy(n){const{inputs:e,backend:t,attrs:s}=n,{a:o,b:r}=e,{transposeA:i,transposeB:a}=s;ie([o,r],"matMul");const l=o.shape.length,c=r.shape.length,u=i?o.shape[l-2]:o.shape[l-1],h=a?r.shape[c-1]:r.shape[c-2],d=i?o.shape[l-1]:o.shape[l-2],p=a?r.shape[c-2]:r.shape[c-1],f=o.shape.slice(0,-2),m=r.shape.slice(0,-2),g=q(f),x=q(m),w=ge(o.shape.slice(0,-2),r.shape.slice(0,-2)).concat([d,p]);k(u===h,()=>`Error in matMul: inner shapes (${u}) and (${h}) of Tensors with shapes ${o.shape} and ${r.shape} and transposeA=${i} and transposeB=${a} must match.`);const y=i?[g,u,d]:[g,d,u],C=a?[x,p,h]:[x,h,p],v=Ve({inputs:{x:o},backend:t,attrs:{shape:y}}),N=Ve({inputs:{x:r},backend:t,attrs:{shape:C}}),T=i?v.shape[1]:v.shape[2],S=i?v.shape[2]:v.shape[1],I=a?N.shape[1]:N.shape[2],$=Math.max(g,x),R=t.data.get(v.dataId).values,O=t.data.get(N.dataId).values,P=ce(v.shape),M=ce(N.shape),[z,H,U]=i?[P[0],1,P[1]]:[P[0],P[1],1],[j,K,X]=a?[1,M[1],M[0]]:[M[1],1,M[0]],Z=S*I,J=we([$,S,I],v.dtype),te=J.values,ee=t.blockSize;for(let re=0;re<$;re++){const le=re%g,pe=re%x;for(let de=0;de<S;de+=ee){const xe=Math.min(de+ee,S);for(let ye=0;ye<I;ye+=ee){const De=Math.min(ye+ee,I);for(let Me=0;Me<T;Me+=ee){const Xe=Math.min(Me+ee,T);for(let Pe=de;Pe<xe;Pe++)for(let Oe=ye;Oe<De;Oe++){let je=0;for(let Ue=Me;Ue<Xe;Ue++){const Un=R[le*z+Pe*H+Ue*U],gt=O[Ue*j+Oe*K+pe*X];je+=Un*gt}te[re*Z+(Pe*I+Oe)]+=je}}}}}return t.disposeIntermediateTensorInfo(v),t.disposeIntermediateTensorInfo(N),t.makeTensorInfo(w,J.dtype,J.values)}const _D={kernelName:sl,backendName:"cpu",kernelFunc:sy};function LD(n){const{inputs:e,backend:t,attrs:s}=n,{a:o,b:r,bias:i,preluActivationWeights:a}=e,{transposeA:l,transposeB:c,activation:u,leakyreluAlpha:h}=s;let d,p,f;const m=[];d=sy({inputs:{a:o,b:r},attrs:{transposeA:l,transposeB:c},backend:t}),i&&(p=_o({inputs:{a:d,b:i},backend:t}),m.push(d),d=p),u&&(f=Ha(t,d,u,a,h),m.push(d),d=f);for(const x of m)t.disposeIntermediateTensorInfo(x);return d}const MD={kernelName:Ia,backendName:"cpu",kernelFunc:LD};const PD=Fe(Dr,n=>Math.acos(n)),BD={kernelName:Dr,backendName:"cpu",kernelFunc:PD};const zD=Fe(Ar,n=>Math.acosh(n)),VD={kernelName:Ar,backendName:"cpu",kernelFunc:zD};function WD(n){const{inputs:e,backend:t}=n,s=e;ie(e,"addN");const o=s.map(a=>t.data.get(a.dataId).values),r=we(s[0].shape,s[0].dtype),i=r.values;for(let a=0;a<s.length;a++){const l=o[a];for(let c=0;c<i.length;c++)i[c]+=l[c]}return t.makeTensorInfo(r.shape,r.dtype,r.values)}const UD={kernelName:Wu,backendName:"cpu",kernelFunc:WD};function GD(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s;ie(o,"all");const a=Ce(r,o.shape);let l=a;const c=Ke(l,o.shape.length);let u=o;c!=null&&(u=Bt({inputs:{x:o},backend:t,attrs:{perm:c}}),l=Qe(l.length,o.shape.length)),wt("all",l,u.shape.length);const[h,d]=mt(u.shape,l),p=q(d),f=vt(q(h),u.dtype),m=t.data.get(u.dataId).values;for(let x=0;x<f.length;++x){const b=x*p;let w=m[b];for(let y=0;y<p;++y){const C=m[b+y];w=w&&C}f[x]=w}c!=null&&t.disposeIntermediateTensorInfo(u);const g=t.makeTensorInfo(h,u.dtype,f);if(i){const x=ot(h,a),b=Ve({inputs:{x:g},backend:t,attrs:{shape:x}});return t.disposeIntermediateTensorInfo(g),b}return g}const HD={kernelName:Uu,backendName:"cpu",kernelFunc:GD};function jD(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s;ie(o,"any");const a=Ce(r,o.shape);let l=a;const c=Ke(l,o.shape.length);let u=o;c!=null&&(u=Bt({inputs:{x:o},backend:t,attrs:{perm:c}}),l=Qe(l.length,o.shape.length)),wt("any",l,u.shape.length);const[h,d]=mt(u.shape,l),p=q(d),f=vt(q(h),u.dtype),m=t.data.get(u.dataId).values;for(let x=0;x<f.length;++x){const b=x*p;let w=m[b];for(let y=0;y<p;++y){const C=m[b+y];w=w||C}f[x]=w}c!=null&&t.disposeIntermediateTensorInfo(u);const g=t.makeTensorInfo(h,u.dtype,f);if(i){const x=ot(h,a),b=Ve({inputs:{x:g},backend:t,attrs:{shape:x}});return t.disposeIntermediateTensorInfo(g),b}return g}const qD={kernelName:Gu,backendName:"cpu",kernelFunc:jD};function KD(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r}=s;ie(o,"argMax");let i=Ce(r,o.shape);const a=Ke(i,o.shape.length);let l=o;const c=[];a!=null&&(l=Bt({inputs:{x:o},backend:t,attrs:{perm:a}}),c.push(l),i=Qe(i.length,l.shape.length)),i=[i[0]],wt("argMax",i,l.shape.length);const[u,h]=mt(l.shape,i),d=q(u),p=vt(d,"int32"),f=q(h),m=t.data.get(l.dataId).values;for(let g=0;g<p.length;++g){const x=g*f;let b=m[x],w=0;for(let y=0;y<f;++y){const C=m[x+y];C>b&&(b=C,w=y)}p[g]=w}return c.forEach(g=>t.disposeIntermediateTensorInfo(g)),t.makeTensorInfo(u,"int32",p)}const XD={kernelName:Qa,backendName:"cpu",kernelFunc:KD};function YD(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r}=s;ie(o,"argMin");let i=Ce(r,o.shape);const a=Ke(i,o.shape.length);let l=o;const c=[];a!=null&&(l=Bt({inputs:{x:o},backend:t,attrs:{perm:a}}),c.push(l),i=Qe(i.length,l.shape.length)),i=[i[0]],wt("argMin",i,l.shape.length);const[u,h]=mt(l.shape,i),d=q(u),p=vt(d,"int32"),f=q(h),m=t.data.get(l.dataId).values;for(let g=0;g<p.length;++g){const x=g*f;let b=m[x],w=0;for(let y=0;y<f;++y){const C=m[x+y];C<b&&(b=C,w=y)}p[g]=w}return c.forEach(g=>t.disposeIntermediateTensorInfo(g)),t.makeTensorInfo(u,"int32",p)}const ZD={kernelName:el,backendName:"cpu",kernelFunc:YD};const JD=Fe(Fr,n=>Math.asin(n)),QD={kernelName:Fr,backendName:"cpu",kernelFunc:JD};const eA=Fe(Or,n=>Math.asinh(n)),tA={kernelName:Or,backendName:"cpu",kernelFunc:eA};const nA=Fe(_r,n=>Math.atan(n)),sA={kernelName:_r,backendName:"cpu",kernelFunc:nA};const oA=tt((n,e)=>Math.atan2(n,e)),rA=ht(Mr,oA),iA={kernelName:Mr,backendName:"cpu",kernelFunc:rA};const aA=Fe(Lr,n=>Math.atanh(n)),lA={kernelName:Lr,backendName:"cpu",kernelFunc:aA};function cp(n,e,t,s,o,r){const i=o.strideHeight,a=o.strideWidth,l=o.dilationHeight,c=o.dilationWidth,u=o.effectiveFilterHeight,h=o.effectiveFilterWidth,d=o.padInfo.top,p=o.padInfo.left,f=r==="max"?Number.NEGATIVE_INFINITY:Number.POSITIVE_INFINITY,m=we(o.outShape,t),g=m.values,x=o.outShape[1]*o.outShape[2]*o.outShape[3],b=o.outShape[2]*o.outShape[3],w=o.outShape[3];for(let y=0;y<o.batchSize;++y){const C=y*x,v=y*s[0];for(let N=0;N<o.inChannels;++N)for(let T=0;T<o.outHeight;++T){const S=T*i-d,I=Math.max(0,S),$=Math.min(o.inHeight,u+S),R=C+T*b;for(let O=0;O<o.outWidth;++O){const P=O*a-p,M=Math.max(0,P),z=Math.min(o.inWidth,h+P);let H=f,U=0,j=0;for(let X=I;X<$;X+=l){const Z=v+X*s[1];for(let J=M;J<z;J+=c){const te=Z+J*s[2],ee=n[te+N];r==="max"&&ee>H?H=ee:r==="avg"&&(U+=ee,j++)}if(isNaN(H))break}const K=R+O*w+N;g[K]=r==="avg"?U/j:H}}}return m}function oy(n,e,t,s,o=!1,r=!1){const i=we(s.outShape,"int32"),a=s.strideHeight,l=s.strideWidth,c=s.dilationHeight,u=s.dilationWidth,h=s.effectiveFilterHeight,d=s.effectiveFilterWidth,p=s.padInfo.top,f=s.padInfo.left,m=we(e,t,n);for(let g=0;g<s.batchSize;++g)for(let x=0;x<s.inChannels;++x)for(let b=0;b<s.outHeight;++b){const w=b*a-p;let y=w;for(;y<0;)y+=c;const C=Math.min(s.inHeight,h+w);for(let v=0;v<s.outWidth;++v){const N=v*l-f;let T=N;for(;T<0;)T+=u;const S=Math.min(s.inWidth,d+N);let I=Number.NEGATIVE_INFINITY,$=-1;for(let R=y;R<C;R+=c){const O=R-w;for(let P=T;P<S;P+=u){const M=P-N,z=m.get(g,R,P,x);z>I&&(I=z,o?$=r?((g*s.inHeight+R)*s.inWidth+P)*s.inChannels+x:(R*s.inWidth+P)*s.inChannels+x:$=O*d+M)}}i.set($,g,b,v,x)}}return i}function ry(n,e,t,s,o,r){const i=o.strideDepth,a=o.strideHeight,l=o.strideWidth,c=o.dilationDepth,u=o.dilationHeight,h=o.dilationWidth,d=o.effectiveFilterDepth,p=o.effectiveFilterHeight,f=o.effectiveFilterWidth,m=o.padInfo.front,g=o.padInfo.top,x=o.padInfo.left,b=r==="max"?Number.NEGATIVE_INFINITY:Number.POSITIVE_INFINITY,w=we(o.outShape,t),y=w.values,C=o.outShape[1]*o.outShape[2]*o.outShape[3]*o.outShape[4],v=o.outShape[2]*o.outShape[3]*o.outShape[4],N=o.outShape[3]*o.outShape[4],T=o.outShape[4];for(let S=0;S<o.batchSize;++S){const I=S*C,$=S*s[0];for(let R=0;R<o.inChannels;++R)for(let O=0;O<o.outDepth;++O){const P=O*i-m;let M=P;for(;M<0;)M+=c;const z=Math.min(o.inDepth,d+P),H=I+O*v;for(let U=0;U<o.outHeight;++U){const j=U*a-g;let K=j;for(;K<0;)K+=u;const X=Math.min(o.inHeight,p+j),Z=H+U*N;for(let J=0;J<o.outWidth;++J){const te=J*l-x;let ee=te;for(;ee<0;)ee+=h;const re=Math.min(o.inWidth,f+te),le=Z+J*T;let pe=b,de=0,xe=0;for(let De=M;De<z;De+=c){const Me=$+De*s[1];for(let Xe=K;Xe<X;Xe+=u){const Pe=Me+Xe*s[2];for(let Oe=ee;Oe<re;Oe+=h){const je=Pe+Oe*s[3],Ue=n[je+R];if(r==="max"&&Ue>pe?pe=Ue:r==="avg"&&(de+=Ue,xe++),isNaN(pe))break}if(isNaN(pe))break}if(isNaN(pe))break}const ye=le+R;y[ye]=r==="avg"?de/Math.max(xe,1):pe}}}}return w}function cA(n,e){const t=we(e.outShape,"int32"),s=e.strideDepth,o=e.strideHeight,r=e.strideWidth,i=e.dilationDepth,a=e.dilationHeight,l=e.dilationWidth,c=e.effectiveFilterDepth,u=e.effectiveFilterHeight,h=e.effectiveFilterWidth,d=e.padInfo.front,p=e.padInfo.top,f=e.padInfo.left;for(let m=0;m<e.batchSize;++m)for(let g=0;g<e.inChannels;++g)for(let x=0;x<e.outDepth;++x){const b=x*s-d;let w=b;for(;w<0;)w+=i;const y=Math.min(e.inDepth,c+b);for(let C=0;C<e.outHeight;++C){const v=C*o-p;let N=v;for(;N<0;)N+=a;const T=Math.min(e.inHeight,u+v);for(let S=0;S<e.outWidth;++S){const I=S*r-f;let $=I;for(;$<0;)$+=l;const R=Math.min(e.inWidth,h+I);let O=Number.NEGATIVE_INFINITY,P=-1;for(let M=w;M<y;M+=i){const z=M-b;for(let H=N;H<T;H+=a){const U=H-v;for(let j=$;j<R;j+=l){const K=j-I,X=n.get(m,M,H,j,g);X>=O&&(O=X,P=z*u*h+U*u+K)}}}t.set(P,m,x,C,S,g)}}}return t}function uA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e;ie(o,"avgPool");const{filterSize:r,strides:i,pad:a,dimRoundingMode:l}=s,c=1;k(kt(i,c),()=>`Error in avgPool: Either strides or dilations must be 1. Got strides ${i} and dilations '${c}'`);const u=cn(o.shape,r,i,c,a,l);let h;if(u.filterWidth===1&&u.filterHeight===1&&Re(u.inShape,u.outShape))h=Vn({inputs:{x:o},backend:t});else{const d=t.data.get(o.dataId).values,p=ce(o.shape),f=cp(d,o.shape,o.dtype,p,u,"avg");h=t.makeTensorInfo(u.outShape,o.dtype,f.values)}return h}const hA={kernelName:tl,backendName:"cpu",kernelFunc:uA};function dA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{filterSize:r,strides:i,pad:a,dimRoundingMode:l,dataFormat:c}=s;ie(o,"avgPool3d");const u=es(o.shape,r,i,1,a,l,c),h=t.data.get(o.dataId).values,d=ry(h,o.shape,o.dtype,ce(o.shape),u,"avg");return t.makeTensorInfo(d.shape,"float32",d.values)}const pA={kernelName:nl,backendName:"cpu",kernelFunc:dA};function fA(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r}=e,{filterSize:i,strides:a,pad:l,dimRoundingMode:c}=s;ie([o,r],"avgPool3DGrad");const u=es(r.shape,i,a,1,l,c),h=u.strideDepth,d=u.strideHeight,p=u.strideWidth,f=u.filterDepth,m=u.filterHeight,g=u.filterWidth,x=u.dilationDepth,b=u.dilationHeight,w=u.dilationWidth,y=u.effectiveFilterDepth,C=u.effectiveFilterHeight,v=u.effectiveFilterWidth,N=y-1-u.padInfo.front,T=v-1-u.padInfo.left,S=C-1-u.padInfo.top,I=we(r.shape,"float32"),$=1/(f*m*g),R=t.bufferSync(o);for(let O=0;O<u.batchSize;++O)for(let P=0;P<u.inChannels;++P)for(let M=0;M<u.inDepth;++M)for(let z=0;z<u.inHeight;++z)for(let H=0;H<u.inWidth;++H){const U=M-N,j=z-S,K=H-T;let X=0;for(let Z=0;Z<y;Z+=x){const J=(U+Z)/h;if(!(J<0||J>=u.outDepth||Math.floor(J)!==J))for(let te=0;te<C;te+=b){const ee=(j+te)/d;if(!(ee<0||ee>=u.outHeight||Math.floor(ee)!==ee))for(let re=0;re<v;re+=w){const le=(K+re)/p;if(le<0||le>=u.outWidth||Math.floor(le)!==le)continue;const pe=R.get(O,J,ee,le,P);X+=pe}}}I.set(X*$,O,M,z,H,P)}return t.makeTensorInfo(I.shape,I.dtype,I.values)}const mA={kernelName:ju,backendName:"cpu",kernelFunc:fA};function gA(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r}=e,i=r;ie([o,r],"avgPoolGrad");const{filterSize:a,strides:l,pad:c}=s,u=cn(i.shape,a,l,1,c),h=u.strideHeight,d=u.strideWidth,p=u.filterHeight,f=u.filterWidth,m=u.dilationHeight,g=u.dilationWidth,x=u.effectiveFilterHeight,b=u.effectiveFilterWidth,w=b-1-u.padInfo.left,y=x-1-u.padInfo.top,C=we(i.shape,"float32"),v=1/(p*f),N=t.data.get(o.dataId).values,T=we(o.shape,"float32",N);for(let S=0;S<u.batchSize;++S)for(let I=0;I<u.inChannels;++I)for(let $=0;$<u.inHeight;++$)for(let R=0;R<u.inWidth;++R){const O=$-y,P=R-w;let M=0;for(let z=0;z<x;z+=m){const H=(O+z)/h;if(!(H<0||H>=u.outHeight||Math.floor(H)!==H))for(let U=0;U<b;U+=g){const j=(P+U)/d;if(j<0||j>=u.outWidth||Math.floor(j)!==j)continue;const K=T.get(S,H,j,I);M+=K}}C.set(M*v,S,$,R,I)}return t.makeTensorInfo(C.shape,C.dtype,C.values)}const xA={kernelName:Hu,backendName:"cpu",kernelFunc:gA};function bA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,scale:r,offset:i,mean:a,variance:l}=e;k(a.shape.length===l.shape.length,()=>"Batch normalization gradient requires mean and variance to have equal ranks."),k(i==null||a.shape.length===i.shape.length,()=>"Batch normalization gradient requires mean and offset to have equal ranks."),k(r==null||a.shape.length===r.shape.length,()=>"Batch normalization gradient requires mean and scale to have equal ranks."),ie([o,a,l,r,i],"batchNorm");let{varianceEpsilon:c}=s;c==null&&(c=.001);const u=t.data.get(o.dataId).values,h=t.data.get(a.dataId).values,d=t.data.get(l.dataId).values,p=r?t.data.get(r.dataId).values:new Float32Array([1]),f=i?t.data.get(i.dataId).values:new Float32Array([0]),m=new Float32Array(u.length),g=f.length,x=p.length,b=d.length,w=h.length;let y=0,C=0,v=0,N=0;for(let T=0;T<u.length;++T)m[T]=f[y++]+(u[T]-h[C++])*p[v++]/Math.sqrt(d[N++]+c),y>=g&&(y=0),C>=w&&(C=0),v>=x&&(v=0),N>=b&&(N=0);return t.makeTensorInfo(o.shape,o.dtype,m)}const yA={kernelName:ml,backendName:"cpu",kernelFunc:bA};function wA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{blockShape:r,crops:i}=s;ie([o],"batchToSpaceND");const a=r.reduce((x,b)=>x*b),l=Fi(o.shape,r,a),c=Oi(l.length,r.length),u=_i(o.shape,r,a),h=pd(i,r.length),d=fd(u,i,r.length),p=Ve({inputs:{x:o},backend:t,attrs:{shape:l}}),f=Bt({inputs:{x:p},backend:t,attrs:{perm:c}}),m=Ve({inputs:{x:f},backend:t,attrs:{shape:u}}),g=io({inputs:{x:m},backend:t,attrs:{begin:h,size:d}});return t.disposeIntermediateTensorInfo(p),t.disposeIntermediateTensorInfo(f),t.disposeIntermediateTensorInfo(m),g}const CA={kernelName:ol,backendName:"cpu",kernelFunc:wA};function $A(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,weights:r}=e,{size:i}=s,a=t.data.get(o.dataId).values,l=t.data.get(r.dataId).values,c=op(a,l,r.dtype,r.shape,i);return t.makeTensorInfo([i],r.dtype,c)}const vA={kernelName:qu,backendName:"cpu",kernelFunc:$A};function IA(n){const{inputs:e,backend:t}=n,{s0:s,s1:o}=e,r=t.data.get(s.dataId).values,i=t.data.get(o.dataId).values,a=ge(Array.from(r),Array.from(i));return t.makeTensorInfo([a.length],"int32",Int32Array.from(a))}const kA={kernelName:_m,backendName:"cpu",kernelFunc:IA};const SA=Fe(zr,(n,e)=>{const t=e;return n>t.clipValueMax?t.clipValueMax:n<t.clipValueMin?t.clipValueMin:n}),NA={kernelName:zr,backendName:"cpu",kernelFunc:SA};const TA=n=>{const{x:e}=n.inputs,t=n.backend,s=new Float32Array(q(e.shape)),o=t.data.get(e.dataId),r=o.complexTensorInfos.real,i=o.complexTensorInfos.imag,a=t.data.get(r.dataId).values,l=t.data.get(i.dataId).values;for(let c=0;c<a.length;c++){const u=a[c],h=l[c];s[c]=Math.hypot(u,h)}return t.makeOutput(s,e.shape,"float32")},EA={kernelName:rl,backendName:"cpu",kernelFunc:TA};function Lo(n){const{inputs:e,backend:t}=n,{input:s}=e,o=t.data.get(s.dataId).complexTensorInfos.imag,r=t.data.get(o.dataId).values;return t.makeTensorInfo(o.shape,o.dtype,r)}const RA={kernelName:hh,backendName:"cpu",kernelFunc:Lo};function Mo(n){const{inputs:e,backend:t,attrs:s}=n,{axis:o}=s,r=Ce(o,e[0].shape)[0],i=e.map(m=>m.shape);ud(i,r);let a=On(e.map(m=>m.shape),r);if(q(a)===0)return t.makeTensorInfo(a,e[0].dtype,[]);const l=e.filter(m=>q(m.shape)>0);if(l.length===1)return Vn({inputs:{x:l[0]},backend:t});if(l[0].dtype==="complex64"){const m=l.map(y=>ro({inputs:{input:y},backend:t})),g=l.map(y=>Lo({inputs:{input:y},backend:t})),x=Mo({inputs:m,backend:t,attrs:{axis:r}}),b=Mo({inputs:g,backend:t,attrs:{axis:r}}),w=Wt({inputs:{real:x,imag:b},backend:t});return m.forEach(y=>t.disposeIntermediateTensorInfo(y)),g.forEach(y=>t.disposeIntermediateTensorInfo(y)),t.disposeIntermediateTensorInfo(x),t.disposeIntermediateTensorInfo(b),w}const c=l.map(m=>{const x=[-1,q(m.shape.slice(r))];return Ve({inputs:{x:m},backend:t,attrs:{shape:x}})}),u=c.map(m=>({vals:t.data.get(m.dataId).values,shape:m.shape}));a=On(c.map(m=>m.shape),1);const h=c[0].shape[0]===1,d=u1(u,a,e[0].dtype,h),p=On(l.map(m=>m.shape),r),f=t.makeTensorInfo(p,e[0].dtype,d);return c.forEach(m=>t.disposeIntermediateTensorInfo(m)),f}const DA={kernelName:il,backendName:"cpu",kernelFunc:Mo};function iy(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r}=e,{strides:i,pad:a,dataFormat:l,dilations:c,dimRoundingMode:u}=s;ie([o,r],"conv2d");const h=ts(l),d=yt(o.shape,r.shape,i,c,a,u,!1,h),p=d.filterHeight,f=d.filterWidth,m=d.dilationHeight,g=d.dilationWidth,x=d.padInfo.left,b=d.padInfo.top,w=d.dataFormat==="channelsLast",y=new bt(d.outShape,o.dtype),C=ce(o.shape),v=ce(r.shape),N=C[0],T=w?C[1]:C[2],S=w?C[2]:1,I=w?1:C[1],$=y.strides[0],R=w?y.strides[1]:y.strides[2],O=w?y.strides[2]:1,P=w?1:y.strides[1],M=t.data.get(o.dataId).values,z=t.data.get(r.dataId).values,H=y.values;for(let U=0;U<d.batchSize;++U){const j=U*N,K=U*$;for(let X=0;X<d.outHeight;++X){const Z=K+X*R,J=X*d.strideHeight-b;for(let te=0;te<p;++te){const ee=J+te*m;if(ee<0||ee>=d.inHeight)continue;const re=te*v[0],le=j+ee*T;for(let pe=0;pe<d.outWidth;++pe){const de=Z+pe*O,xe=pe*d.strideWidth-x;for(let ye=0;ye<f;++ye){const De=xe+ye*g;if(De<0||De>=d.inWidth)continue;const Me=re+ye*v[1],Xe=le+De*S;let Pe=Me;for(let Oe=0;Oe<d.inChannels;++Oe){const je=M[Xe+Oe*I];for(let Ue=0;Ue<d.outChannels;++Ue)H[de+Ue*P]+=je*z[Pe+Ue];Pe+=d.outChannels}}}}}}return t.makeTensorInfo(y.shape,y.dtype,H)}const AA={kernelName:al,backendName:"cpu",kernelFunc:iy};function FA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,dy:r}=e,{strides:i,pad:a,dataFormat:l,dimRoundingMode:c,filterShape:u}=s;ie([o,r],"conv2dBackpropFilter");const h=ts(l),d=yt(o.shape,u,i,1,a,c,!1,h),{strideHeight:p,strideWidth:f,filterHeight:m,filterWidth:g}=d,x=d.dataFormat==="channelsLast",b=new bt(d.filterShape,"float32"),w=d.padInfo.left,y=d.padInfo.top,C=t.data.get(o.dataId).values,v=t.data.get(r.dataId).values,N=new bt(o.shape,o.dtype,C),T=new bt(r.shape,r.dtype,v);for(let S=0;S<m;++S){const I=Math.max(0,Math.ceil((y-S)/p)),$=Math.min(d.outHeight,(d.inHeight+y-S)/p);for(let R=0;R<g;++R){const O=Math.max(0,Math.ceil((w-R)/f)),P=Math.min(d.outWidth,(d.inWidth+w-R)/f);for(let M=0;M<d.inChannels;++M)for(let z=0;z<d.outChannels;++z){let H=0;for(let U=0;U<d.batchSize;++U)for(let j=I;j<$;++j){const K=S+j*p-y;for(let X=O;X<P;++X){const Z=R+X*f-w;x?H+=N.get(U,K,Z,M)*T.get(U,j,X,z):H+=N.get(U,M,K,Z)*T.get(U,z,j,X)}}b.set(H,S,R,M,z)}}}return t.makeTensorInfo(b.shape,b.dtype,b.values)}const OA={kernelName:Yu,backendName:"cpu",kernelFunc:FA};function _A(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,filter:r}=e,{inputShape:i,strides:a,pad:l,dataFormat:c,dimRoundingMode:u}=s;ie([o,r],"conv2dBackpropInput");const h=ce(r.shape),d=ce(o.shape);let p=ts(c);const f=yt(i,r.shape,a,1,l,u,!1,p),m=new bt(f.inShape,"float32"),g=m.values,x=t.data.get(o.dataId).values,b=t.data.get(r.dataId).values,[w,y,C]=h,{batchSize:v,filterHeight:N,filterWidth:T,inChannels:S,inHeight:I,inWidth:$,outChannels:R,outHeight:O,outWidth:P,strideHeight:M,strideWidth:z}=f;p=f.dataFormat;const H=N-1-f.padInfo.top,U=T-1-f.padInfo.left,j=p==="channelsLast",K=m.strides[0],X=j?m.strides[1]:m.strides[2],Z=j?m.strides[2]:1,J=j?1:m.strides[1],te=d[0],ee=j?d[1]:d[2],re=j?d[2]:1,le=j?1:d[1];for(let pe=0;pe<v;++pe)for(let de=0;de<S;++de)for(let xe=0;xe<I;++xe){const ye=xe-H,De=Math.max(0,Math.ceil(ye/M)),Me=Math.min(O,(N+ye)/M);for(let Xe=0;Xe<$;++Xe){const Pe=Xe-U,Oe=Math.max(0,Math.ceil(Pe/z)),je=Math.min(P,(T+Pe)/z);let Ue=0;for(let gt=De;gt<Me;++gt){const ss=gt*M-ye;for(let qt=Oe;qt<je;++qt){const Fs=qt*z-Pe,dn=te*pe+ee*gt+re*qt,Gn=w*(N-1-ss)+y*(T-1-Fs)+C*de;for(let os=0;os<R;++os){const rs=x[dn+le*os],is=b[Gn+os];Ue+=rs*is}}}const Un=K*pe+X*xe+Z*Xe+J*de;g[Un]=Ue}}return t.makeTensorInfo(m.shape,m.dtype,m.values)}const LA={kernelName:ll,backendName:"cpu",kernelFunc:_A};function MA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r}=e,{strides:i,pad:a,dilations:l}=s;ie([o,r],"conv3d");const c=ks(o.shape,r.shape,i,l,a),{filterDepth:u,filterHeight:h,filterWidth:d,dilationDepth:p,dilationHeight:f,dilationWidth:m,padInfo:g}=c,x=g.front,b=g.left,w=g.top,y=new bt(c.outShape,o.dtype),C=t.data.get(o.dataId).values,v=t.data.get(r.dataId).values,N=y.values,T=ce(o.shape),S=ce(r.shape);for(let I=0;I<c.batchSize;++I){const $=I*T[0],R=I*y.strides[0];for(let O=0;O<c.outDepth;++O){const P=R+O*y.strides[1],M=O*c.strideDepth-x;for(let z=0;z<u;++z){const H=M+z*p;if(H<0||H>=c.inDepth)continue;const U=z*S[0],j=$+H*T[1];for(let K=0;K<c.outHeight;++K){const X=P+K*y.strides[2],Z=K*c.strideHeight-w;for(let J=0;J<h;++J){const te=Z+J*f;if(te<0||te>=c.inHeight)continue;const ee=U+J*S[1],re=j+te*T[2];for(let le=0;le<c.outWidth;++le){const pe=X+le*c.outChannels,de=le*c.strideWidth-b;for(let xe=0;xe<d;++xe){const ye=de+xe*m;if(ye<0||ye>=c.inWidth)continue;const De=ee+xe*S[2],Me=re+ye*c.inChannels;let Xe=De;for(let Pe=0;Pe<c.inChannels;++Pe){const Oe=C[Me+Pe];for(let je=0;je<c.outChannels;++je)N[pe+je]+=Oe*v[Xe+je];Xe+=c.outChannels}}}}}}}}return t.makeTensorInfo(y.shape,y.dtype,y.values)}const PA={kernelName:cl,backendName:"cpu",kernelFunc:MA};function BA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,dy:r}=e,{strides:i,pad:a,filterShape:l}=s;ie([o,r],"conv3dBackpropFilterV2");const c=ce(o.shape),u=ce(r.shape),h=ks(o.shape,l,i,1,a),d=h.strideDepth,p=h.strideHeight,f=h.strideWidth,m=h.filterDepth,g=h.filterHeight,x=h.filterWidth,b=new bt(h.filterShape,"float32"),w=b.values,[y,C,v,N]=b.strides,T=t.data.get(r.dataId).values,[S,I,$,R]=u,O=t.data.get(o.dataId).values,[P,M,z,H]=c,U=h.padInfo.front,j=h.padInfo.left,K=h.padInfo.top;for(let X=0;X<m;++X){const Z=Math.max(0,Math.ceil((U-X)/d)),J=Math.min(h.outDepth,(h.inDepth+U-X)/d),te=X*y;for(let ee=0;ee<g;++ee){const re=Math.max(0,Math.ceil((K-ee)/p)),le=Math.min(h.outHeight,(h.inHeight+K-ee)/p),pe=ee*C+te;for(let de=0;de<x;++de){const xe=Math.max(0,Math.ceil((j-de)/f)),ye=Math.min(h.outWidth,(h.inWidth+j-de)/f),De=de*v+pe;for(let Me=0;Me<h.inChannels;++Me){const Xe=Me*N+De;for(let Pe=0;Pe<h.outChannels;++Pe){let Oe=0;for(let je=0;je<h.batchSize;++je){const Ue=je*P,Un=je*S;for(let gt=Z;gt<J;++gt){const qt=(X+gt*d-U)*M+Ue,Fs=gt*I+Un;for(let dn=re;dn<le;++dn){const os=(ee+dn*p-K)*z+qt,rs=dn*$+Fs;for(let is=xe;is<ye;++is){const kc=(de+is*f-j)*H+os,Sc=is*R+rs;Oe+=O[kc+Me]*T[Sc+Pe]}}}}w[Xe+Pe]=Oe}}}}}return t.makeTensorInfo(b.shape,b.dtype,b.values)}const zA={kernelName:Zu,backendName:"cpu",kernelFunc:BA};function VA(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,filter:r}=e,{pad:i,strides:a,inputShape:l}=s;ie([o],"conv3dBackpropInputV2");const c=ce(o.shape),u=ce(r.shape),h=ks(l,r.shape,a,1,i),d=new bt(h.inShape,"float32"),p=d.values,[f,m,g,x]=d.strides,b=t.data.get(o.dataId).values,[w,y,C,v]=c,N=t.data.get(r.dataId).values,[T,S,I,$]=u,{batchSize:R,filterDepth:O,filterHeight:P,filterWidth:M,inChannels:z,inDepth:H,inHeight:U,inWidth:j,outChannels:K,outDepth:X,outHeight:Z,outWidth:J,strideDepth:te,strideHeight:ee,strideWidth:re}=h,le=O-1-h.padInfo.front,pe=P-1-h.padInfo.top,de=M-1-h.padInfo.left;for(let xe=0;xe<R;++xe)for(let ye=0;ye<z;++ye)for(let De=0;De<H;++De){const Me=De-le,Xe=Math.max(0,Math.ceil(Me/te)),Pe=Math.min(X,(O+Me)/te);for(let Oe=0;Oe<U;++Oe){const je=Oe-pe,Ue=Math.max(0,Math.ceil(je/ee)),Un=Math.min(Z,(P+je)/ee);for(let gt=0;gt<j;++gt){const ss=gt-de,qt=Math.max(0,Math.ceil(ss/re)),Fs=Math.min(J,(M+ss)/re);let dn=0;for(let Gn=Xe;Gn<Pe;++Gn){const os=Gn*te-Me;for(let rs=Ue;rs<Un;++rs){const is=rs*ee-je;for(let nr=qt;nr<Fs;++nr){const kc=nr*re-ss,Sc=w*xe+y*Gn+C*rs+v*nr,aw=T*(O-1-os)+S*(P-1-is)+I*(M-1-kc)+$*ye;for(let Zi=0;Zi<K;++Zi){const lw=b[Sc+Zi],cw=N[aw+Zi];dn+=lw*cw}}}}p[f*xe+m*De+g*Oe+x*gt+ye]=dn}}}return t.makeTensorInfo(d.shape,d.dtype,d.values)}const WA={kernelName:Ju,backendName:"cpu",kernelFunc:VA};const UA=Fe(Vr,n=>Math.cos(n)),GA={kernelName:Vr,backendName:"cpu",kernelFunc:UA};const HA=Fe(Wr,n=>Math.cosh(n)),jA={kernelName:Wr,backendName:"cpu",kernelFunc:HA};function qA(n){const{inputs:e,backend:t,attrs:s}=n,{image:o,boxes:r,boxInd:i}=e,{cropSize:a,method:l,extrapolationValue:c}=s,[u,h,d,p]=o.shape,f=r.shape[0],[m,g]=a,x=we([f,m,g,p],"float32"),b=t.data.get(r.dataId).values,w=t.data.get(i.dataId).values,y=t.data.get(o.dataId).values,C=ce(o.shape),v=ce(x.shape);for(let N=0;N<f;N++){const T=N*4,S=b[T],I=b[T+1],$=b[T+2],R=b[T+3],O=w[N];if(O>=u)continue;const P=m>1?($-S)*(h-1)/(m-1):0,M=g>1?(R-I)*(d-1)/(g-1):0;for(let z=0;z<m;z++){const H=m>1?S*(h-1)+z*P:.5*(S+$)*(h-1);if(H<0||H>h-1){for(let U=0;U<g;U++)for(let j=0;j<p;j++){const K=j+U*v[2]+z*v[1]+N*v[0];x.values[K]=c}continue}if(l==="bilinear"){const U=Math.floor(H),j=Math.ceil(H),K=H-U;for(let X=0;X<g;X++){const Z=g>1?I*(d-1)+X*M:.5*(I+R)*(d-1);if(Z<0||Z>d-1){for(let re=0;re<p;re++){const le=re+X*v[2]+z*v[1]+N*v[0];x.values[le]=c}continue}const J=Math.floor(Z),te=Math.ceil(Z),ee=Z-J;for(let re=0;re<p;re++){let le=re+J*C[2]+U*C[1]+O*C[0];const pe=y[le];le=re+te*C[2]+U*C[1]+O*C[0];const de=y[le];le=re+J*C[2]+j*C[1]+O*C[0];const xe=y[le];le=re+te*C[2]+j*C[1]+O*C[0];const ye=y[le],De=pe+(de-pe)*ee,Me=xe+(ye-xe)*ee;le=re+X*v[2]+z*v[1]+N*v[0],x.values[le]=De+(Me-De)*K}}}else for(let U=0;U<g;++U){const j=g>1?I*(d-1)+U*M:.5*(I+R)*(d-1);if(j<0||j>d-1){for(let Z=0;Z<p;Z++){const J=Z+U*v[2]+z*v[1]+N*v[0];x.values[J]=c}continue}const K=Math.round(j),X=Math.round(H);for(let Z=0;Z<p;Z++){const J=Z+K*C[2]+X*C[1]+O*C[0],te=Z+U*v[2]+z*v[1]+N*v[0];x.values[te]=y[J]}}}}return t.makeTensorInfo(x.shape,x.dtype,x.values)}const KA={kernelName:eh,backendName:"cpu",kernelFunc:qA};function XA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,exclusive:i,reverse:a}=s;ie(o,"cumprod");const l=Ke([r],o.shape.length);let c=o;l!=null&&(c=Bt({inputs:{x:o},backend:t,attrs:{perm:l}}));const u=Qe(1,o.shape.length)[0];if(u!==c.shape.length-1)throw new Error(`backend.cumprod in CPU expects an inner-most axis=${c.shape.length-1} but got axis=${u}`);const h=Gt(c.dtype,"int32"),d=Bu(q(c.shape),h),p=t.data.get(c.dataId).values,f=c.shape[c.shape.length-1],m=a?(x,b)=>x+f-b-1:(x,b)=>x+b;for(let x=0;x<p.length;x+=f)for(let b=0;b<f;b++){const w=m(x,b);if(b===0)d[w]=i?1:p[w];else{const y=m(x,b-1);d[w]=i?p[y]*d[y]:p[w]*d[y]}}const g=t.makeTensorInfo(c.shape,h,d);if(l!=null){const x=Ss(l),b=Bt({inputs:{x:g},backend:t,attrs:{perm:x}});return t.disposeIntermediateTensorInfo(g),t.disposeIntermediateTensorInfo(c),b}return g}const YA={kernelName:Qu,backendName:"cpu",kernelFunc:XA};function ZA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,exclusive:i,reverse:a}=s;ie(o,"cumsum");const l=Ke([r],o.shape.length);let c=o;l!=null&&(c=Bt({inputs:{x:o},backend:t,attrs:{perm:l}}));const u=Qe(1,o.shape.length)[0];if(u!==c.shape.length-1)throw new Error(`backend.cumsum in CPU expects an inner-most axis=${c.shape.length-1} but got axis=${u}`);const h=Gt(c.dtype,"int32"),d=vt(q(c.shape),h),p=t.data.get(c.dataId).values,f=c.shape[c.shape.length-1],m=a?(x,b)=>x+f-b-1:(x,b)=>x+b;for(let x=0;x<p.length;x+=f)for(let b=0;b<f;b++){const w=m(x,b);if(b===0)d[w]=i?0:p[w];else{const y=m(x,b-1);d[w]=i?p[y]+d[y]:p[w]+d[y]}}const g=t.makeTensorInfo(c.shape,h,d);if(l!=null){const x=Ss(l),b=Bt({inputs:{x:g},backend:t,attrs:{perm:x}});return t.disposeIntermediateTensorInfo(g),t.disposeIntermediateTensorInfo(c),b}return g}const JA={kernelName:ul,backendName:"cpu",kernelFunc:ZA};function QA(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,weights:r}=e,{size:i,binaryOutput:a}=s;if(o.shape.length===1){const l=t.data.get(o.dataId).values,c=t.data.get(r.dataId).values,u=op(l,c,r.dtype,r.shape,i);return t.makeTensorInfo([i],r.dtype,u)}else if(o.shape.length===2){const l=t.bufferSync(o),c=t.bufferSync(r),u=a1(l,c,i,a);return t.makeTensorInfo(u.shape,r.dtype,u.values)}throw new Error(`Error in denseBincount: input must be at most rank 2, but got rank${o.shape.length}.`)}const eF={kernelName:th,backendName:"cpu",kernelFunc:QA};function tF(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{blockSize:r,dataFormat:i}=s;k(i==="NHWC",()=>`Only NHWC dataFormat supported on CPU for depthToSpace. Got ${i}`);const a=o.shape[0],l=o.shape[1],c=o.shape[2],u=o.shape[3],h=l*r,d=c*r,p=u/(r*r),f=t.data.get(o.dataId).values,m=new Float32Array(a*h*d*p);let g=0;for(let x=0;x<a;++x)for(let b=0;b<h;++b){const w=Math.floor(b/r),y=b%r;for(let C=0;C<d;++C){const v=Math.floor(C/r),N=C%r,T=(y*r+N)*p;for(let S=0;S<p;++S){const $=S+T+u*(v+c*(w+l*x));m[g++]=f[$]}}}return t.makeTensorInfo([a,h,d,p],o.dtype,m)}const nF={kernelName:nh,backendName:"cpu",kernelFunc:tF};function ay(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r}=e,{strides:i,pad:a,dilations:l,dimRoundingMode:c}=s;ie([o,r],"depthwiseConv2DNative");const u=ce(o.shape),h=ce(r.shape);let d=l;d==null&&(d=[1,1]),k(kt(i,d),()=>`Error in depthwiseConv2d: Either strides or dilations must be 1. Got strides ${i} and dilations '${d}'`);const p=yt(o.shape,r.shape,i,d,a,c,!0),{filterHeight:f,filterWidth:m,dilationHeight:g,dilationWidth:x,padInfo:b}=p,w=b.left,y=b.top,C=p.outChannels/p.inChannels,v=new bt(p.outShape,o.dtype),N=t.data.get(o.dataId).values,T=t.data.get(r.dataId).values,S=v.values;for(let I=0;I<p.batchSize;++I){const $=I*u[0],R=I*v.strides[0];for(let O=0;O<p.outHeight;++O){const P=R+O*v.strides[1],M=O*p.strideHeight-y;for(let z=0;z<f;++z){const H=M+z*g;if(H<0||H>=p.inHeight)continue;const U=z*h[0],j=$+H*u[1];for(let K=0;K<p.outWidth;++K){const X=P+K*v.strides[2],Z=K*p.strideWidth-w;for(let J=0;J<m;++J){const te=Z+J*x;if(te<0||te>=p.inWidth)continue;const ee=U+J*h[1],re=j+te*p.inChannels;let le=X,pe=ee;for(let de=0;de<p.inChannels;++de){const xe=N[re+de];for(let ye=0;ye<C;++ye)S[le+ye]+=xe*T[pe+ye];le+=C,pe+=C}}}}}}return t.makeTensorInfo(v.shape,v.dtype,v.values)}const sF={kernelName:hl,backendName:"cpu",kernelFunc:ay};function oF(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,dy:r}=e,{strides:i,dilations:a,pad:l,dimRoundingMode:c,filterShape:u}=s;ie([o,r],"depthwiseConv2dNativeBackpropFilter");const h=yt(o.shape,u,i,a,l,c,!0),{strideHeight:d,strideWidth:p,filterHeight:f,filterWidth:m}=h,g=new bt(h.filterShape,"float32"),x=h.padInfo.left,b=h.padInfo.top,w=h.outChannels/h.inChannels,y=t.data.get(o.dataId).values,C=new bt(o.shape,o.dtype,y),v=t.data.get(r.dataId).values,N=new bt(r.shape,r.dtype,v);for(let T=0;T<f;++T){const S=Math.max(0,Math.ceil((b-T)/d)),I=Math.min(h.outHeight,(h.inHeight+b-T)/d);for(let $=0;$<m;++$){const R=Math.max(0,Math.ceil((x-$)/p)),O=Math.min(h.outWidth,(h.inWidth+x-$)/p);for(let P=0;P<h.outChannels;++P){const M=Math.trunc(P/w),z=P%w;let H=0;for(let U=0;U<h.batchSize;++U)for(let j=S;j<I;++j){const K=T+j*d-b;for(let X=R;X<O;++X){const Z=$+X*p-x;H+=C.get(U,K,Z,M)*N.get(U,j,X,P)}}g.set(H,T,$,M,z)}}}return t.makeTensorInfo(g.shape,g.dtype,g.values)}const rF={kernelName:sh,backendName:"cpu",kernelFunc:oF};function iF(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,filter:r}=e,{strides:i,dilations:a,pad:l,dimRoundingMode:c,inputShape:u}=s;ie([o,r],"depthwiseConv2DNativeBackpropInput");const h=ce(o.shape),d=ce(r.shape),p=yt(u,r.shape,i,a,l,c,!0),f=new bt(p.inShape,"float32"),m=f.values,[g,x,b]=f.strides,w=t.data.get(o.dataId).values,[y,C,v]=h,N=t.data.get(r.dataId).values,[T,S,I]=d,{batchSize:$,filterHeight:R,filterWidth:O,inChannels:P,inHeight:M,inWidth:z,outChannels:H,outHeight:U,outWidth:j,strideHeight:K,strideWidth:X}=p,Z=R-1-p.padInfo.top,J=O-1-p.padInfo.left,te=H/P;for(let ee=0;ee<$;++ee)for(let re=0;re<P;++re)for(let le=0;le<M;++le){const pe=le-Z,de=Math.max(0,Math.ceil(pe/K)),xe=Math.min(U,(R+pe)/K);for(let ye=0;ye<z;++ye){const De=ye-J,Me=Math.max(0,Math.ceil(De/X)),Xe=Math.min(j,(O+De)/X);let Pe=0;for(let Oe=de;Oe<xe;++Oe){const je=Oe*K-pe;for(let Ue=Me;Ue<Xe;++Ue){const Un=Ue*X-De,gt=y*ee+C*Oe+v*Ue,ss=T*(R-1-je)+S*(O-1-Un)+I*re;for(let qt=0;qt<te;++qt){const Fs=re*te+qt,dn=w[gt+Fs],Gn=N[ss+qt];Pe+=dn*Gn}}}m[g*ee+x*le+b*ye+re]=Pe}}return t.makeTensorInfo(f.shape,f.dtype,f.values)}const aF={kernelName:oh,backendName:"cpu",kernelFunc:iF};function lF(n){const{inputs:e,backend:t}=n,{x:s}=e,o=q(s.shape),r=t.data.get(s.dataId).values,i=we([o,o],s.dtype),a=i.values;for(let c=0;c<r.length;c++)a[c*o+c]=r[c];const l=[...s.shape,...s.shape];return t.makeTensorInfo(l,i.dtype,i.values)}const cF={kernelName:Lm,backendName:"cpu",kernelFunc:lF};const uF={kernelName:dl,backendName:"cpu",kernelFunc:({inputs:n,backend:e,attrs:t})=>{const{x:s,filter:o}=n,{strides:r,pad:i,dilations:a}=t,l=e,c=l.data.get(s.dataId).values,u=s.shape.length,h=l.data.get(o.dataId).values,d=o.shape.length,{batchSize:p,inHeight:f,inWidth:m,inChannels:g,outHeight:x,outWidth:b,padInfo:w,strideHeight:y,strideWidth:C,filterHeight:v,filterWidth:N,dilationHeight:T,dilationWidth:S,outShape:I}=Ti(s.shape,o.shape,r,i,"NHWC",a),$=q(I),R=I.length,O=Ye(s.dtype,$);for(let M=0;M<p;++M)for(let z=0;z<x;++z){const H=z*y-w.top;for(let U=0;U<b;++U){const j=U*C-w.left;for(let K=0;K<g;++K){let X=Number.MIN_SAFE_INTEGER;for(let J=0;J<v;++J){const te=H+J*T;if(te>=0&&te<f)for(let ee=0;ee<N;++ee){const re=j+ee*S;if(re>=0&&re<m){const le=An([M,te,re,K],u,ce(s.shape)),pe=An([J,ee,K],d,ce(o.shape)),de=c[le]+h[pe];de>X&&(X=de)}}}const Z=An([M,z,U,K],R,ce(I));O[Z]=X}}}return{dataId:l.write(lo(O,s.dtype),I,s.dtype),shape:I,dtype:s.dtype}}};const hF={kernelName:Qc,backendName:"cpu",kernelFunc:({inputs:n,backend:e,attrs:t})=>{const{x:s,filter:o,dy:r}=n,{strides:i,pad:a,dilations:l}=t,c=e,u=bn(s.shape,c.data.get(s.dataId).values),h=bn(o.shape,c.data.get(o.dataId).values),{batchSize:d,inHeight:p,inWidth:f,inChannels:m,outHeight:g,outWidth:x,padInfo:b,strideHeight:w,strideWidth:y,filterHeight:C,filterWidth:v,dilationHeight:N,dilationWidth:T,outShape:S}=Ti(s.shape,o.shape,i,a,"NHWC",l);k(r.rank===S.length,()=>`Error in ${Qc}, dy must have the same rank as output ${S.length}, but got ${r.rank}`);const I=bn(S,c.data.get(r.dataId).values),$=Am(o.shape,o.dtype);for(let O=0;O<d;++O)for(let P=0;P<g;++P){const M=P*w-b.top;for(let z=0;z<x;++z){const H=z*y-b.left;for(let U=0;U<m;++U){let j=Number.MIN_SAFE_INTEGER,K=0,X=0;for(let Z=0;Z<C;++Z){const J=M+Z*N;if(J>=0&&J<p)for(let te=0;te<v;++te){const ee=H+te*T;if(ee>=0&&ee<f){const re=u[O][J][ee][U]+h[Z][te][U];re>j&&(j=re,K=Z,X=te)}}}$[K][X][U]+=I[O][P][z][U]}}}return{dataId:c.write(lo($,s.dtype),o.shape,o.dtype),shape:o.shape,dtype:o.dtype}}};const dF={kernelName:Jc,backendName:"cpu",kernelFunc:({inputs:n,backend:e,attrs:t})=>{const{x:s,filter:o,dy:r}=n,{strides:i,pad:a,dilations:l}=t,c=e,u=bn(s.shape,c.data.get(s.dataId).values),h=bn(o.shape,c.data.get(o.dataId).values),{batchSize:d,inHeight:p,inWidth:f,inChannels:m,outHeight:g,outWidth:x,padInfo:b,strideHeight:w,strideWidth:y,filterHeight:C,filterWidth:v,dilationHeight:N,dilationWidth:T,outShape:S}=Ti(s.shape,o.shape,i,a,"NHWC",l);k(r.rank===S.length,()=>`Error in ${Jc}, dy must have the same rank as output ${S.length}, but got ${r.rank}`);const I=bn(S,c.data.get(r.dataId).values),$=Am(s.shape,s.dtype);for(let O=0;O<d;++O)for(let P=0;P<g;++P){const M=P*w-b.top;for(let z=0;z<x;++z){const H=z*y-b.left;for(let U=0;U<m;++U){let j=Number.MIN_SAFE_INTEGER,K=M<0?0:M,X=H<0?0:H;for(let Z=0;Z<C;++Z){const J=M+Z*N;if(J>=0&&J<p)for(let te=0;te<v;++te){const ee=H+te*T;if(ee>=0&&ee<f){const re=u[O][J][ee][U]+h[Z][te][U];re>j&&(j=re,K=J,X=ee)}}}$[O][K][X][U]+=I[O][P][z][U]}}}return{dataId:c.write(lo($,s.dtype),s.shape,s.dtype),shape:s.shape,dtype:s.dtype}}};function pF(n){const{inputs:e,backend:t,attrs:s}=n,{image:o}=e,{canvas:r,options:i}=s,{contextOptions:a,imageOptions:l}=i||{},c=l?.alpha||1,u=a?.contextType||"2d";if(u!=="2d")throw new Error(`Context type ${a.contextType} is not supported by the CPU backend.`);const h=r.getContext(u,a?.contextAttributes||{});if(h==null)throw new Error(`Could not get the context with ${u} type.`);const[d,p]=o.shape.slice(0,2),f=o.shape.length===2?1:o.shape[2],m=t.data.get(o.dataId).values,g=o.dtype==="float32"?255:1,x=new Uint8ClampedArray(p*d*4);for(let w=0;w<d*p;++w){const y=[0,0,0,255*c];for(let v=0;v<f;v++){const N=m[w*f+v];if(o.dtype==="float32"){if(N<0||N>1)throw new Error(`Tensor values for a float32 Tensor must be in the range [0 - 1] but encountered ${N}.`)}else if(o.dtype==="int32"&&(N<0||N>255))throw new Error(`Tensor values for a int32 Tensor must be in the range [0 - 255] but encountered ${N}.`);f===1?(y[0]=N*g,y[1]=N*g,y[2]=N*g):y[v]=N*g}const C=w*4;x[C+0]=Math.round(y[0]),x[C+1]=Math.round(y[1]),x[C+2]=Math.round(y[2]),x[C+3]=Math.round(y[3])}r.width=p,r.height=d;const b=new ImageData(x,p,d);return h.putImageData(b,0,0),o}const fF={kernelName:zw,backendName:"cpu",kernelFunc:pF};function Hi(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s;ie(o,"sum");let a;o.dtype==="bool"?a=Cs({inputs:{x:o},backend:t,attrs:{dtype:"int32"}}):a=Vn({inputs:{x:o},backend:t});const l=a.shape.length,c=Ce(r,a.shape),u=Ke(c,l);let h=c,d=a;u!=null&&(d=Bt({inputs:{x:a},backend:t,attrs:{perm:u}}),h=Qe(h.length,l)),wt("sum",h,d.shape.length);const[p,f]=mt(d.shape,h),m=Gt(d.dtype,"int32");let g=Ua(t,p,m);const x=q(f),b=t.data.get(g.dataId).values,w=t.data.get(d.dataId).values;for(let y=0;y<b.length;++y){const C=y*x;let v=0;for(let N=0;N<x;++N)v+=w[C+N];b[y]=v}if(i){const y=ot(g.shape,c),C=g;g=Ve({inputs:{x:g},backend:t,attrs:{shape:y}}),t.disposeIntermediateTensorInfo(C)}return t.disposeIntermediateTensorInfo(a),u!=null&&t.disposeIntermediateTensorInfo(d),g}const mF={kernelName:Hl,backendName:"cpu",kernelFunc:Hi};function gF(n){const{inputs:e,backend:t,attrs:s}=n,{equation:o}=s,r=e,{allDims:i,summedDims:a,idDims:l}=$d(o,r.length);Id(i.length,l,r);const{path:c,steps:u}=kd(a,l),h=u.length;let d=null,p=i.length;const f=[];for(let m=0;m<h;++m){for(const g of u[m]){const{permutationIndices:x,expandDims:b}=vd(p,l[g]);let w;Sd(x)?w=r[g]:(w=Bt({inputs:{x:r[g]},backend:t,attrs:{perm:x}}),f.push(w));const y=w.shape.slice();for(let C=0;C<b.length;++C)y.splice(b[C],0,1);Re(w.shape,y)||(w=Ve({inputs:{x:w},backend:t,attrs:{shape:y}}),f.push(w)),d===null?d=w:(d=yc({inputs:{a:w,b:d},backend:t}),f.push(d))}m<h-1&&(c[m]>=0&&(d=Hi({inputs:{x:d},backend:t,attrs:{axis:c[m]-(i.length-p),keepDims:!1}}),f.push(d)),p--)}for(const m of f)m!==d&&t.disposeIntermediateTensorInfo(m);return d}const xF={kernelName:rh,backendName:"cpu",kernelFunc:gF};function bF(n){const{inputs:e,backend:t}=n,{dy:s,y:o}=e;ie([s,o],"eluGrad");const r=new Float32Array(q(o.shape)),i=t.data.get(o.dataId).values,a=t.data.get(s.dataId).values;for(let l=0;l<i.length;++l){const c=i[l];c>=0?r[l]=a[l]:r[l]=a[l]*(c+1)}return t.makeTensorInfo(o.shape,"float32",r)}const yF={kernelName:ih,backendName:"cpu",kernelFunc:bF};const wF=md,CF=gd,$F=xd,vF=bd,IF=yd,kF=wd,SF=Fe(Hr,n=>{const e=Math.sign(n),t=Math.abs(n),s=1/(1+wF*t);return e*(1-((((kF*s+IF)*s+vF)*s+$F)*s+CF)*s*Math.exp(-t*t))}),NF={kernelName:Hr,backendName:"cpu",kernelFunc:SF};function ja(n){const{inputs:e,backend:t,attrs:s}=n,{input:o}=e,{dim:r}=s,i=o.shape.length,a=o.shape.slice();let l=r;return r<0&&(k(-(i+1)<=r,()=>`Axis must be in the interval [${-(i+1)}, ${i}]`),l=i+r+1),a.splice(l,0,1),Ve({inputs:{x:o},backend:t,attrs:{shape:a}})}const TF={kernelName:fl,backendName:"cpu",kernelFunc:ja};const EF=tt((n,e)=>n/e),up=ht(Ur,EF),ku={kernelName:Ur,backendName:"cpu",kernelFunc:up};function ly(n,e,t){const s=n.shape,o=s[0],r=s[1],i=t.data.get(n.dataId),a=i.complexTensorInfos.real,l=i.complexTensorInfos.imag,c=[o,r],u=q(c),h=$t("float32",u),d=$t("float32",u);for(let g=0;g<o;g++){const x=io({inputs:{x:a},backend:t,attrs:{begin:[g,0],size:[1,r]}}),b=io({inputs:{x:l},backend:t,attrs:{begin:[g,0],size:[1,r]}}),w=Wt({inputs:{real:x,imag:b},backend:t}),{real:y,imag:C}=RF(w,e,t),v=Zn(y,C);for(let N=0;N<r;N++){const T=Cd(v,N);h[g*r+N]=T.real,d[g*r+N]=T.imag}t.disposeIntermediateTensorInfo(x),t.disposeIntermediateTensorInfo(b),t.disposeIntermediateTensorInfo(w)}const p=t.makeTensorInfo(c,"float32",h),f=t.makeTensorInfo(c,"float32",d),m=Wt({inputs:{real:p,imag:f},backend:t});return t.disposeIntermediateTensorInfo(p),t.disposeIntermediateTensorInfo(f),m}function RF(n,e,t){const s=q(n.shape),o=t.data.get(n.dataId),r=t.data.get(o.complexTensorInfos.real.dataId).values,i=t.data.get(o.complexTensorInfos.imag.dataId).values;if(DF(s)){const a=Su(r,i,s,e,t),l=[n.shape[0],n.shape[1]];if(e){const c=t.makeTensorInfo(l,"float32",a.real),u=t.makeTensorInfo(l,"float32",a.imag),h=t.makeTensorInfo([],"float32",vs(s,"float32")),d=Vn({inputs:{x:h},backend:t}),p=ku.kernelFunc({inputs:{a:c,b:h},backend:t}),f=ku.kernelFunc({inputs:{a:u,b:d},backend:t}),m=t.data.get(p.dataId).values,g=t.data.get(f.dataId).values;return t.disposeIntermediateTensorInfo(c),t.disposeIntermediateTensorInfo(u),t.disposeIntermediateTensorInfo(h),t.disposeIntermediateTensorInfo(d),t.disposeIntermediateTensorInfo(p),t.disposeIntermediateTensorInfo(f),{real:m,imag:g}}return a}else{const a=Zn(r,i),l=AF(a,s,e);return $x(l)}}function DF(n){return(n&n-1)===0}function Su(n,e,t,s,o){if(t===1)return{real:n,imag:e};const r=Zn(n,e),i=t/2,a=vx(r),l=a.real,c=a.imag,u=[l.length],h=o.makeTensorInfo(u,"float32",l),d=o.makeTensorInfo(u,"float32",c),p=Wt({inputs:{real:h,imag:d},backend:o}),f=Ix(r),m=f.real,g=f.imag,x=[m.length],b=o.makeTensorInfo(x,"float32",m),w=o.makeTensorInfo(x,"float32",g),y=Wt({inputs:{real:b,imag:w},backend:o}),C=Su(l,c,i,s,o),v=C.real,N=C.imag,T=[v.length],S=o.makeTensorInfo(T,"float32",v),I=o.makeTensorInfo(T,"float32",N),$=Wt({inputs:{real:S,imag:I},backend:o}),R=Su(m,g,i,s,o),O=R.real,P=R.imag,M=[O.length],z=o.makeTensorInfo(M,"float32",O),H=o.makeTensorInfo(M,"float32",P),U=Wt({inputs:{real:z,imag:H},backend:o}),j=Sx(t,s),K=[j.real.length],X=o.makeTensorInfo(K,"float32",j.real),Z=o.makeTensorInfo(K,"float32",j.imag),J=Wt({inputs:{real:X,imag:Z},backend:o}),te=yc({inputs:{a:J,b:U},backend:o}),ee=_o({inputs:{a:$,b:te},backend:o}),re=lp({inputs:{a:$,b:te},backend:o}),le=ro({inputs:{input:ee},backend:o}),pe=ro({inputs:{input:re},backend:o}),de=Lo({inputs:{input:ee},backend:o}),xe=Lo({inputs:{input:re},backend:o}),ye=Mo({inputs:[le,pe],backend:o,attrs:{axis:0}}),De=Mo({inputs:[de,xe],backend:o,attrs:{axis:0}}),Me=o.data.get(ye.dataId).values,Xe=o.data.get(De.dataId).values;return o.disposeIntermediateTensorInfo(h),o.disposeIntermediateTensorInfo(d),o.disposeIntermediateTensorInfo(p),o.disposeIntermediateTensorInfo(b),o.disposeIntermediateTensorInfo(w),o.disposeIntermediateTensorInfo(y),o.disposeIntermediateTensorInfo(S),o.disposeIntermediateTensorInfo(I),o.disposeIntermediateTensorInfo($),o.disposeIntermediateTensorInfo(z),o.disposeIntermediateTensorInfo(H),o.disposeIntermediateTensorInfo(U),o.disposeIntermediateTensorInfo(X),o.disposeIntermediateTensorInfo(Z),o.disposeIntermediateTensorInfo(J),o.disposeIntermediateTensorInfo(te),o.disposeIntermediateTensorInfo(ee),o.disposeIntermediateTensorInfo(re),o.disposeIntermediateTensorInfo(le),o.disposeIntermediateTensorInfo(de),o.disposeIntermediateTensorInfo(pe),o.disposeIntermediateTensorInfo(xe),o.disposeIntermediateTensorInfo(ye),o.disposeIntermediateTensorInfo(De),{real:Me,imag:Xe}}function AF(n,e,t){const s=new Float32Array(e*2);for(let o=0;o<e;o++){let r=0,i=0;for(let a=0;a<e;a++){const l=Nx(o*a,e,t),c=Cd(n,a);r+=c.real*l.real-c.imag*l.imag,i+=c.real*l.imag+c.imag*l.real}t&&(r/=e,i/=e),kx(s,r,i,o)}return s}function FF(n){const{inputs:e,backend:t}=n,{input:s}=e,o=q(s.shape),r=s.shape[s.shape.length-1],i=o/r,a=Ve({inputs:{x:s},backend:t,attrs:{shape:[i,r]}}),l=ly(a,!1,t),c=Ve({inputs:{x:l},backend:t,attrs:{shape:s.shape}});return t.disposeIntermediateTensorInfo(a),t.disposeIntermediateTensorInfo(l),c}const OF={kernelName:ah,backendName:"cpu",kernelFunc:FF};function hp(n){const{backend:e,attrs:t}=n,{shape:s,value:o,dtype:r}=t,i=r||zo(o),a=Ye(i,q(s));return LF(a,o,i),e.makeTensorInfo(s,i,a)}const _F={kernelName:lh,backendName:"cpu",kernelFunc:hp};function LF(n,e,t){n.fill(e)}const MF={kernelName:ch,backendName:"cpu",kernelFunc:({inputs:n,attrs:e,backend:t})=>{const{image:s}=n,o=t,r=$t(s.dtype,q(s.shape)),[i,a,l,c]=s.shape,u=o.data.get(s.dataId).values;for(let d=0;d<i;d++){const p=d*l*a*c;for(let f=0;f<a;f++){const m=f*(l*c);for(let g=0;g<l;g++){const x=g*c;for(let b=0;b<c;b++){const w=Math.round(l-g-1),y=p+m+x+b;let C=u[y];if(w>=0&&w<l){const v=w*c,N=p+m+v+b;C=u[N]}r[y]=C}}}}return{dataId:o.write(r,s.shape,s.dtype),shape:s.shape,dtype:s.dtype}}};function PF(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r,bias:i,preluActivationWeights:a}=e,{strides:l,pad:c,dataFormat:u,dilations:h,dimRoundingMode:d,activation:p,leakyreluAlpha:f}=s;let m=iy({inputs:{x:o,filter:r},backend:t,attrs:{strides:l,pad:c,dataFormat:u,dilations:h,dimRoundingMode:d}});if(i){const g=m;if(u==="NCHW"&&i.shape.length===1&&i.shape[0]!==1){const x=Ve({inputs:{x:i},backend:t,attrs:{shape:[i.shape[0],1,1]}});m=_o({inputs:{a:m,b:x},backend:t}),t.disposeIntermediateTensorInfo(x)}else m=_o({inputs:{a:m,b:i},backend:t});t.disposeIntermediateTensorInfo(g)}if(p){const g=m;if(u==="NCHW"&&p==="prelu"&&a.shape.length===1&&a.shape[0]!==1){const x=Ve({inputs:{x:a},backend:t,attrs:{shape:[a.shape[0],1,1]}});m=Ha(t,m,p,x,f),t.disposeIntermediateTensorInfo(x)}else m=Ha(t,m,p,a,f);t.disposeIntermediateTensorInfo(g)}return m}const BF={kernelName:ka,backendName:"cpu",kernelFunc:PF};function zF(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r,bias:i,preluActivationWeights:a}=e,{strides:l,pad:c,dataFormat:u,dilations:h,dimRoundingMode:d,activation:p,leakyreluAlpha:f}=s;let m=ay({inputs:{x:o,filter:r},backend:t,attrs:{strides:l,pad:c,dataFormat:u,dilations:h,dimRoundingMode:d}});if(i){const g=m;m=_o({inputs:{a:m,b:i},backend:t}),t.disposeIntermediateTensorInfo(g)}if(p){const g=m;m=Ha(t,m,p,a,f),t.disposeIntermediateTensorInfo(g)}return m}const VF={kernelName:tg,backendName:"cpu",kernelFunc:zF};function WF(n){const{inputs:e,backend:t}=n,{params:s,indices:o}=e,r=q(s.shape),i=o.shape,a=i[i.length-1],[l,c,u,h]=ld(s,o);if(c===0)return t.makeTensorInfo(l,s.dtype,[]);const d=t.data.get(o.dataId).values,p=t.bufferSync(s),f=b1(d,p,s.dtype,c,a,u,h,s.shape,r);return t.makeTensorInfo(l,s.dtype,f.values)}const UF={kernelName:Mm,backendName:"cpu",kernelFunc:WF};function GF(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,indices:r}=e,{axis:i,batchDims:a}=s;ie([o,r],"gatherV2");const l=Ce(i,o.shape)[0],c=t.data.get(r.dataId).values,u=o.shape[l];for(let y=0;y<c.length;++y){const C=c[y];k(C<=u-1&&C>=0,()=>`GatherV2: the index value ${C} is not in [0, ${u-1}]`)}let h=a;a==null&&(h=0);const d=q(r.shape),p=Bx(o,r,l,h),f=Ve({inputs:{x:o},backend:t,attrs:{shape:[p.batchSize,p.outerSize,p.dimSize,p.sliceSize]}}),m=Ve({inputs:{x:r},backend:t,attrs:{shape:[p.batchSize,d/p.batchSize]}}),g=[p.batchSize,p.outerSize,d/p.batchSize,p.sliceSize],x=t.bufferSync(m),b=t.bufferSync(f),w=y1(b,x,g);return t.disposeIntermediateTensorInfo(f),t.disposeIntermediateTensorInfo(m),t.makeTensorInfo(p.outputShape,w.dtype,w.values)}const HF={kernelName:gl,backendName:"cpu",kernelFunc:GF};function jF(n){const{inputs:e,backend:t}=n,{input:s}=e,o=q(s.shape),r=s.shape[s.shape.length-1],i=o/r,a=Ve({inputs:{x:s},backend:t,attrs:{shape:[i,r]}}),l=ly(a,!0,t),c=Ve({inputs:{x:l},backend:t,attrs:{shape:s.shape}});return t.disposeIntermediateTensorInfo(a),t.disposeIntermediateTensorInfo(l),c}const qF={kernelName:uh,backendName:"cpu",kernelFunc:jF};const KF=Fe(Jr,n=>Number.isFinite(n)?1:0,"bool"),XF={kernelName:Jr,backendName:"cpu",kernelFunc:KF};const YF=Fe(Qr,n=>Math.abs(n)===1/0?1:0,"bool"),ZF={kernelName:Qr,backendName:"cpu",kernelFunc:YF};const JF=Fe(ei,n=>Number.isNaN(n)?1:0,"bool"),QF={kernelName:ei,backendName:"cpu",kernelFunc:JF};function eO(n){const{backend:e,attrs:t}=n,{start:s,stop:o,num:r}=t,i=I1(s,o,r);return e.makeTensorInfo([i.length],"float32",i)}const tO={kernelName:Pm,backendName:"cpu",kernelFunc:eO};const nO=Fe(ni,n=>Math.log1p(n)),sO={kernelName:ni,backendName:"cpu",kernelFunc:nO};const oO=tt((n,e)=>n&&e),rO=ht(Cl,oO,null,"bool"),iO={kernelName:Cl,backendName:"cpu",kernelFunc:rO};const aO=Fe($l,n=>n?0:1,"bool"),lO={kernelName:$l,backendName:"cpu",kernelFunc:aO};const cO=tt((n,e)=>n||e),uO=ht(vl,cO,null,"bool"),hO={kernelName:vl,backendName:"cpu",kernelFunc:uO};function dO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{depthRadius:r,bias:i,alpha:a,beta:l}=s;ie(o,"LRN");const c=o.shape[3],u=c-1,h=t.data.get(o.dataId).values,d=q(o.shape),p=new Float32Array(d);function f(m){const g=m%c;let x=m-g+Math.max(0,g-r);const b=m-g+Math.min(g+r,u);let w=0;for(;x<=b;x++){const y=h[x];w+=y*y}return w}for(let m=0;m<d;m++){const g=f(m),x=h[m]*Math.pow(i+a*g,-l);p[m]=x}return t.makeTensorInfo(o.shape,o.dtype,p)}const pO={kernelName:Il,backendName:"cpu",kernelFunc:dO};function fO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,y:r,dy:i}=e,{depthRadius:a,bias:l,alpha:c,beta:u}=s;ie(i,"LRNGrad");const h=q(i.shape),d=i.shape[3],p=t.data.get(i.dataId).values,f=t.data.get(o.dataId).values,m=t.data.get(r.dataId).values,g=new Float32Array(h),x=h;for(let b=0;b<x;b++){const w=b%d,y=b-w+Math.max(0,w-a),C=b-w+Math.min(d,w+a+1);let v=0;for(let N=y;N<C;N++)v+=Math.pow(f[N],2);v=c*v+l;for(let N=y;N<C;N++){let T=-2*c*u*f[N]*m[b]/v;b===N&&(T+=Math.pow(v,-u)),T*=p[b],g[N]+=T}}return t.makeTensorInfo(i.shape,o.dtype,g)}const mO={kernelName:dh,backendName:"cpu",kernelFunc:fO};function cy(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{reductionIndices:r,keepDims:i}=s,a=t;let l=o.shape;const c=l.length,u=Ce(r,l);let h=u;const d=Ke(h,c);let p=a.data.get(o.dataId).values;if(d!=null){const y=new Array(c);for(let C=0;C<y.length;C++)y[C]=l[d[C]];p=ip(p,l,o.dtype,d,y),h=Qe(h.length,c),l=y}ie(o,"max"),wt("max",h,c);const[f,m]=mt(l,h),g=q(m),x=S1(p,g,f,o.dtype),b=a.write(x,f,o.dtype);let w=f;return i&&(w=ot(f,u)),{dataId:b,shape:w,dtype:o.dtype}}const gO={kernelName:kl,backendName:"cpu",kernelFunc:cy};function xO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e;ie(o,"maxPool");const{filterSize:r,strides:i,pad:a,dimRoundingMode:l}=s,c=1;k(kt(i,c),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${i} and dilations '${c}'`);const u=cn(o.shape,r,i,c,a,l);let h;if(u.filterWidth===1&&u.filterHeight===1&&Re(u.inShape,u.outShape))h=Vn({inputs:{x:o},backend:t});else{const d=t.data.get(o.dataId).values,p=ce(o.shape),f=cp(d,o.shape,o.dtype,p,u,"max");h=t.makeTensorInfo(u.outShape,o.dtype,f.values)}return h}const bO={kernelName:Sl,backendName:"cpu",kernelFunc:xO};function yO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{filterSize:r,strides:i,pad:a,dimRoundingMode:l,dataFormat:c}=s;ie(o,"maxPool3d");const u=es(o.shape,r,i,1,a,l,c),h=t.data.get(o.dataId).values,d=ry(h,o.shape,o.dtype,ce(o.shape),u,"max");return t.makeTensorInfo(d.shape,"float32",d.values)}const wO={kernelName:Nl,backendName:"cpu",kernelFunc:yO};function CO(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r}=e,{filterSize:i,strides:a,pad:l,dimRoundingMode:c}=s;ie([o,r],"maxPool3DGrad");const u=es(r.shape,i,a,1,l,c),h=t.bufferSync(r),d=cA(h,u),p=u.strideDepth,f=u.strideHeight,m=u.strideWidth,g=u.dilationDepth,x=u.dilationHeight,b=u.dilationWidth,w=u.effectiveFilterDepth,y=u.effectiveFilterHeight,C=u.effectiveFilterWidth,v=w-1-u.padInfo.front,N=C-1-u.padInfo.left,T=y-1-u.padInfo.top,S=we(r.shape,"float32"),I=t.bufferSync(o);for(let $=0;$<u.batchSize;++$)for(let R=0;R<u.inChannels;++R)for(let O=0;O<u.inDepth;++O)for(let P=0;P<u.inHeight;++P)for(let M=0;M<u.inWidth;++M){const z=O-v,H=P-T,U=M-N;let j=0;for(let K=0;K<w;K+=g){const X=(z+K)/p;if(!(X<0||X>=u.outDepth||Math.floor(X)!==X))for(let Z=0;Z<y;Z+=x){const J=(H+Z)/f;if(!(J<0||J>=u.outHeight||Math.floor(J)!==J))for(let te=0;te<C;te+=b){const ee=(U+te)/m;if(ee<0||ee>=u.outWidth||Math.floor(ee)!==ee)continue;const re=w*y*C-1-d.get($,X,J,ee,R),le=K*y*C+Z*C+te,pe=re===le?1:0;if(pe===0)continue;const de=I.get($,X,J,ee,R);j+=de*pe}}}S.set(j,$,O,P,M,R)}return t.makeTensorInfo(S.shape,S.dtype,S.values)}const $O={kernelName:fh,backendName:"cpu",kernelFunc:CO};function vO(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r,output:i}=e,a=r;ie([r,i],"maxPoolGrad");const{filterSize:l,strides:c,pad:u,dimRoundingMode:h}=s,d=cn(a.shape,l,c,1,u,h),p=t.data.get(a.dataId).values,f=we(d.outShape,a.dtype,oy(p,a.shape,a.dtype,d).values),m=d.strideHeight,g=d.strideWidth,x=d.dilationHeight,b=d.dilationWidth,w=d.effectiveFilterHeight,y=d.effectiveFilterWidth,C=y-1-d.padInfo.left,v=w-1-d.padInfo.top,N=we(a.shape,"float32"),T=t.data.get(o.dataId).values,S=we(o.shape,"float32",T);for(let I=0;I<d.batchSize;++I)for(let $=0;$<d.inChannels;++$)for(let R=0;R<d.inHeight;++R)for(let O=0;O<d.inWidth;++O){const P=R-v,M=O-C;let z=0;for(let H=0;H<w;H+=x){const U=(P+H)/m;if(!(U<0||U>=d.outHeight||Math.floor(U)!==U))for(let j=0;j<y;j+=b){const K=(M+j)/g;if(K<0||K>=d.outWidth||Math.floor(K)!==K)continue;const X=w*y-1-f.get(I,U,K,$),Z=H*y+j,J=X===Z?1:0;if(J===0)continue;const te=S.get(I,U,K,$);z+=te*J}}N.set(z,I,R,O,$)}return t.makeTensorInfo(N.shape,N.dtype,N.values)}const IO={kernelName:ph,backendName:"cpu",kernelFunc:vO};function kO(n,e,t,s,o){const r=ce(e),i=cp(n,e,t,r,o,"max"),a=oy(n,e,t,o,!0,s);return[i.values,a.values]}const SO={kernelName:Bm,backendName:"cpu",kernelFunc:({inputs:n,attrs:e,backend:t})=>{const{x:s}=n,{filterSize:o,strides:r,pad:i,includeBatchInIndex:a}=e,l=t;ie(s,"MaxPoolWithArgmax");const c=l.data.get(s.dataId).values,u=cn(s.shape,o,r,[1,1],i),[h,d]=kO(c,s.shape,s.dtype,a,u),p=l.write(h,u.outShape,s.dtype),f=l.write(d,u.outShape,s.dtype);return[{dataId:p,shape:u.outShape,dtype:s.dtype},{dataId:f,shape:u.outShape,dtype:"int32"}]}};function NO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s,a=Ce(r,o.shape),c=mt(o.shape,a)[1],u=q(c),h=[],d=t.makeTensorInfo([],"float32",new Float32Array([u]));h.push(d);const p=Cs({inputs:{x:o},backend:t,attrs:{dtype:"float32"}});h.push(p);const f=up({inputs:{a:p,b:d},backend:t});h.push(f);const m=Hi({inputs:{x:f},backend:t,attrs:{axis:r,keepDims:i}});return h.forEach(g=>t.disposeIntermediateTensorInfo(g)),m}const TO={kernelName:Tl,backendName:"cpu",kernelFunc:NO};function EO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s;ie(o,"min");const a=Ce(r,o.shape);let l=a;const c=Ke(l,o.shape.length);let u=o;c!=null&&(u=Bt({inputs:{x:o},backend:t,attrs:{perm:c}}),l=Qe(l.length,o.shape.length)),wt("min",l,u.shape.length);const[h,d]=mt(u.shape,l),p=q(d),f=vt(q(h),u.dtype),m=t.data.get(u.dataId).values;for(let x=0;x<f.length;++x){const b=x*p;let w=m[b];for(let y=0;y<p;++y){const C=m[b+y];(Number.isNaN(C)||C<w)&&(w=C)}f[x]=w}c!=null&&t.disposeIntermediateTensorInfo(u);const g=t.makeTensorInfo(h,u.dtype,f);if(i){const x=ot(h,a),b=Ve({inputs:{x:g},backend:t,attrs:{shape:x}});return t.disposeIntermediateTensorInfo(g),b}return g}const RO={kernelName:El,backendName:"cpu",kernelFunc:EO};function DO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{paddings:r,mode:i}=s;ie(o,"mirrorPad");const a=r.map((w,y)=>w[0]+o.shape[y]+w[1]),l=r.map(w=>w[0]),c=r.map((w,y)=>w[0]+o.shape[y]),u=i==="reflect"?0:1,h=t.data.get(o.dataId).values,d=o.shape.length,p=ce(o.shape),f=q(a),m=a.length,g=ce(a),x=$t(o.dtype,f);for(let w=0;w<f;w++){let y=Vo(w,m,g);for(let v=0;v<m;v++)y[v]<l[v]?y[v]=l[v]*2-y[v]-u:y[v]>=c[v]&&(y[v]=(c[v]-1)*2-y[v]+u);y=y.map((v,N)=>v-l[N]);const C=An(y,d,p);x[w]=h[C]}return{dataId:t.write(x,a,o.dtype),shape:a,dtype:o.dtype}}const AO={kernelName:Rl,backendName:"cpu",kernelFunc:DO};const FO=tt(((n,e)=>{const t=n%e;return n<0&&e<0||n>=0&&e>=0?t:(t+e)%e})),OO=ht(ri,FO),_O={kernelName:ri,backendName:"cpu",kernelFunc:OO};function uy(n){const{inputs:e,backend:t,attrs:s}=n,{logits:o}=e,{dim:r}=s,i=o.shape.length;let a=r;if(a===-1&&(a=i-1),a!==i-1)throw Error(`Softmax along a non-last dimension is not yet supported. Logits was rank ${i} and dim was ${a}`);const l=Ce([a],o.shape),c=cy({inputs:{x:o},backend:t,attrs:{reductionIndices:l,keepDims:!1}}),u=ot(c.shape,l),h=Ve({inputs:{x:c},backend:t,attrs:{shape:u}}),d=lp({inputs:{a:o,b:h},backend:t}),p=f1({inputs:{x:d},backend:t}),f=Hi({inputs:{x:p},backend:t,attrs:{axis:l,keepDims:!1}}),m=Ve({inputs:{x:f},backend:t,attrs:{shape:u}}),g=up({inputs:{a:p,b:m},backend:t});return t.disposeIntermediateTensorInfo(c),t.disposeIntermediateTensorInfo(h),t.disposeIntermediateTensorInfo(d),t.disposeIntermediateTensorInfo(p),t.disposeIntermediateTensorInfo(f),t.disposeIntermediateTensorInfo(m),g}const LO={kernelName:Kl,backendName:"cpu",kernelFunc:uy};function MO(n){const{inputs:e,backend:t,attrs:s}=n,{logits:o}=e,{numSamples:r,seed:i,normalized:a}=s;ie(o,"multinomial");const l=a?o:uy({inputs:{logits:o},backend:t,attrs:{dim:-1}}),c=l.shape[0],u=l.shape[1],h=t.data.get(l.dataId).values,d=[c,r],p=vt(q(d),"int32");for(let f=0;f<c;++f){const m=f*u,g=new Float32Array(u-1);g[0]=h[m];for(let w=1;w<g.length;++w)g[w]=g[w-1]+h[m+w];const x=qh.alea(i.toString()),b=f*r;for(let w=0;w<r;++w){const y=x();p[b+w]=g.length;for(let C=0;C<g.length;C++)if(y<g[C]){p[b+w]=C;break}}}return a||t.disposeIntermediateTensorInfo(l),t.makeTensorInfo(d,"int32",p)}const PO={kernelName:zm,backendName:"cpu",kernelFunc:MO};const BO=nd;function zO(n){const{inputs:e,backend:t,attrs:s}=n,{boxes:o,scores:r}=e,{maxOutputSize:i,iouThreshold:a,scoreThreshold:l}=s;ie(o,"NonMaxSuppression");const c=t.data.get(o.dataId).values,u=t.data.get(r.dataId).values,{selectedIndices:h}=BO(c,u,i,a,l);return t.makeTensorInfo([h.length],"int32",new Int32Array(h))}const VO={kernelName:mh,backendName:"cpu",kernelFunc:zO};const WO=sd;function UO(n){const{inputs:e,backend:t,attrs:s}=n,{boxes:o,scores:r}=e,{maxOutputSize:i,iouThreshold:a,scoreThreshold:l,padToMaxOutputSize:c}=s;ie(o,"NonMaxSuppressionPadded");const u=t.data.get(o.dataId).values,h=t.data.get(r.dataId).values,{selectedIndices:d,validOutputs:p}=WO(u,h,i,a,l,c);return[t.makeTensorInfo([d.length],"int32",new Int32Array(d)),t.makeTensorInfo([],"int32",new Int32Array([p]))]}const GO={kernelName:gh,backendName:"cpu",kernelFunc:UO};const HO=od;function jO(n){const{inputs:e,backend:t,attrs:s}=n,{boxes:o,scores:r}=e,{maxOutputSize:i,iouThreshold:a,scoreThreshold:l,softNmsSigma:c}=s;ie(o,"NonMaxSuppressionWithScore");const u=t.data.get(o.dataId).values,h=t.data.get(r.dataId).values,d=i,p=a,f=l,m=c,{selectedIndices:g,selectedScores:x}=HO(u,h,d,p,f,m);return[t.makeTensorInfo([g.length],"int32",new Int32Array(g)),t.makeTensorInfo([x.length],"float32",new Float32Array(x))]}const qO={kernelName:xh,backendName:"cpu",kernelFunc:jO};function KO(n){const{inputs:e,backend:t,attrs:s}=n,{indices:o}=e,{dtype:r,depth:i,onValue:a,offValue:l}=s;ie(o,"oneHot");const c=q(o.shape),u=new Float32Array(c*i);u.fill(l);const h=t.data.get(o.dataId).values;for(let d=0;d<c;++d)h[d]>=0&&h[d]<i&&(u[d*i+h[d]]=a);return t.makeTensorInfo([...o.shape,i],r,u)}const XO={kernelName:Ol,backendName:"cpu",kernelFunc:KO};function qa(n){const{inputs:e,backend:t}=n,{x:s}=e;if(s.dtype==="string")throw new Error("zerosLike is not supported for string tensors");if(s.dtype==="complex64"){const o=ro({inputs:{input:s},backend:t}),r=qa({inputs:{x:o},backend:t}),i=Lo({inputs:{input:s},backend:t}),a=qa({inputs:{x:i},backend:t}),l=Wt({inputs:{real:r,imag:a},backend:t});return t.disposeIntermediateTensorInfo(o),t.disposeIntermediateTensorInfo(r),t.disposeIntermediateTensorInfo(i),t.disposeIntermediateTensorInfo(a),l}else return hp({backend:t,attrs:{shape:s.shape,value:0,dtype:s.dtype}})}const YO={kernelName:Zl,backendName:"cpu",kernelFunc:qa};function hy(n){const{inputs:e,backend:t}=n,{x:s}=e;if(s.dtype==="string")throw new Error("onesLike is not supported for string tensors");if(s.dtype==="complex64"){const o=ro({inputs:{input:s},backend:t}),r=hy({inputs:{x:o},backend:t}),i=Lo({inputs:{input:s},backend:t}),a=qa({inputs:{x:i},backend:t}),l=Wt({inputs:{real:r,imag:a},backend:t});return t.disposeIntermediateTensorInfo(o),t.disposeIntermediateTensorInfo(r),t.disposeIntermediateTensorInfo(i),t.disposeIntermediateTensorInfo(a),l}else return hp({backend:t,attrs:{shape:s.shape,value:1,dtype:s.dtype}})}const ZO={kernelName:Fl,backendName:"cpu",kernelFunc:hy};function dy(n){const{inputs:e,backend:t,attrs:s}=n,{axis:o}=s;if(e.length===1)return ja({inputs:{input:e[0]},backend:t,attrs:{dim:o}});const r=e[0].shape,i=e[0].dtype;e.forEach(u=>{Mu(r,u.shape,"All tensors passed to stack must have matching shapes"),k(i===u.dtype,()=>"All tensors passed to stack must have matching dtypes")});const a=[],l=e.map(u=>{const h=ja({inputs:{input:u},backend:t,attrs:{dim:o}});return a.push(h),h}),c=Mo({inputs:l,backend:t,attrs:{axis:o}});return a.forEach(u=>t.disposeIntermediateTensorInfo(u)),c}const JO={kernelName:_l,backendName:"cpu",kernelFunc:dy};function QO(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{paddings:r,constantValue:i}=s;ie(o,"pad");const a=r.map((b,w)=>b[0]+o.shape[w]+b[1]),l=r.map(b=>b[0]),c=t.data.get(o.dataId).values,u=q(o.shape),h=o.shape.length,d=ce(o.shape),p=q(a),f=a.length,m=ce(a),g=$t(o.dtype,p);i!==0&&g.fill(i);for(let b=0;b<u;b++){const y=Vo(b,h,d).map((v,N)=>v+l[N]),C=An(y,f,m);g[C]=c[b]}return{dataId:t.write(g,a,o.dtype),shape:a,dtype:o.dtype}}const py={kernelName:Ll,backendName:"cpu",kernelFunc:QO};const e_=tt((n,e)=>Math.pow(n,e)),t_=ht(ai,e_),n_={kernelName:ai,backendName:"cpu",kernelFunc:t_};function s_(n){const{inputs:e,backend:t,attrs:s}=n,{paramsNestedSplits:o,paramsDenseValues:r,indices:i}=e,{outputRaggedRank:a}=s,l=o.map(x=>t.data.get(x.dataId).values),c=o.map(x=>x.shape),u=t.data.get(r.dataId).values,h=t.data.get(i.dataId).values,[d,p,f]=A1(l,c,u,r.shape,r.dtype,h,i.shape),m=d.map(x=>t.makeTensorInfo([x.length],"int32",x)),g=t.makeTensorInfo(f,r.dtype,p);return m.concat([g])}const o_={kernelName:Vm,backendName:"cpu",kernelFunc:s_};function r_(n){const{inputs:e,backend:t}=n,{starts:s,limits:o,deltas:r}=e,i=t.data.get(s.dataId).values,a=t.data.get(o.dataId).values,l=t.data.get(r.dataId).values,[c,u]=F1(i,s.shape,s.dtype,a,o.shape,l,r.shape),h=t.makeTensorInfo([c.length],"int32",c),d=t.makeTensorInfo([u.length],s.dtype,u);return[h,d]}const i_={kernelName:Wm,backendName:"cpu",kernelFunc:r_};function a_(n){const{inputs:e,backend:t,attrs:s}=n,{shape:o,values:r,defaultValue:i,rowPartitionTensors:a}=e,{rowPartitionTypes:l}=s,c=t.data.get(o.dataId).values,u=t.data.get(r.dataId).values,h=t.data.get(i.dataId).values,d=a.map(g=>t.data.get(g.dataId).values),p=a.map(g=>g.shape),[f,m]=O1(c,o.shape,u,r.shape,r.dtype,h,i.shape,d,p,l);return t.makeTensorInfo(f,r.dtype,m)}const l_={kernelName:Um,backendName:"cpu",kernelFunc:a_};function c_(n){const{backend:e,attrs:t}=n,{start:s,stop:o,dtype:r,step:i}=t,a=_1(s,o,i,r);return e.makeTensorInfo([a.length],r,a)}const u_={kernelName:bh,backendName:"cpu",kernelFunc:c_};const h_=Fe(li,n=>1/n),d_={kernelName:li,backendName:"cpu",kernelFunc:h_};function p_(n){const{inputs:e,backend:t,attrs:s}=n,{images:o}=e,{alignCorners:r,halfPixelCenters:i,size:a}=s;ie(o,"resizeBilinear");const l=ce(o.shape),[c,u]=a,[h,d,p,f]=o.shape,m=t.data.get(o.dataId).values,g=new Float32Array(q([h,c,u,f])),x=[r&&c>1?d-1:d,r&&u>1?p-1:p],b=[r&&c>1?c-1:c,r&&u>1?u-1:u];let w=0;const y=x[0]/b[0],C=x[1]/b[1];for(let v=0;v<h;v++)for(let N=0;N<c;N++){let T;i?T=y*(N+.5)-.5:T=y*N;const S=Math.max(0,Math.floor(T)),I=T-S,$=Math.min(d-1,Math.ceil(T)),R=v*l[0]+S*l[1],O=v*l[0]+$*l[1];for(let P=0;P<u;P++){let M;i?M=C*(P+.5)-.5:M=C*P;const z=Math.max(0,Math.floor(M)),H=M-z,U=Math.min(p-1,Math.ceil(M)),j=R+z*l[2],K=O+z*l[2],X=R+U*l[2],Z=O+U*l[2];for(let J=0;J<f;J++){const te=m[j+J],ee=m[K+J],re=m[X+J],le=m[Z+J],pe=te+(re-te)*H,de=ee+(le-ee)*H,xe=pe+(de-pe)*I;g[w++]=xe}}}return t.makeTensorInfo([h,c,u,f],"float32",g)}const f_={kernelName:Vl,backendName:"cpu",kernelFunc:p_};function m_(n){const{inputs:e,backend:t,attrs:s}=n,{images:o,dy:r}=e,{alignCorners:i}=s;ie([r,o],"resizeBilinearGrad");const a=ce(o.shape),[l,c,u,h]=o.shape,[,d,p]=r.shape,f=new Float32Array(l*c*u*h),m=[i&&d>1?c-1:c,i&&p>1?u-1:u],g=[i&&d>1?d-1:d,i&&p>1?p-1:p],x=m[0]/g[0],b=m[1]/g[1],w=t.data.get(r.dataId).values;let y=0;for(let C=0;C<l;C++){const v=C*a[0];for(let N=0;N<d;N++){const T=N*x,S=Math.floor(T),I=Math.min(Math.ceil(T),c-1),$=v+S*a[1],R=v+I*a[1],O=T-S,P=1-O;for(let M=0;M<p;M++){const z=M*b,H=Math.floor(z),U=Math.min(Math.ceil(z),u-1),j=z-H,K=1-j,X=$+H*a[2],Z=$+U*a[2],J=R+H*a[2],te=R+U*a[2],ee=P*K,re=P*j,le=O*K,pe=O*j;for(let de=0;de<h;de++){const xe=w[y++];f[X+de]+=xe*ee,f[Z+de]+=xe*re,f[J+de]+=xe*le,f[te+de]+=xe*pe}}}}return t.makeTensorInfo([l,u,c,h],"float32",f)}const g_={kernelName:Ch,backendName:"cpu",kernelFunc:m_};function x_(n){const{inputs:e,backend:t,attrs:s}=n,{images:o}=e,{alignCorners:r,halfPixelCenters:i,size:a}=s;ie(o,"resizeNearestNeighbor");const l=ce(o.shape),[c,u]=a,[h,d,p,f]=o.shape,m=t.data.get(o.dataId).values,g=new Float32Array(h*c*u*f),x=[r&&c>1?d-1:d,r&&u>1?p-1:p],b=[r&&c>1?c-1:c,r&&u>1?u-1:u],w=x[0]/b[0],y=x[1]/b[1];let C=0;for(let v=0;v<h;v++){const N=v*l[0];for(let T=0;T<c;T++){const S=i?w*(T+.5):w*T;let I=Math.min(d-1,r?Math.round(S):Math.floor(S));i&&(I=Math.max(0,I));const $=N+I*l[1];for(let R=0;R<u;R++){const O=i?y*(R+.5):y*R;let P=Math.min(p-1,r?Math.round(O):Math.floor(O));i&&(P=Math.max(0,P));const M=$+P*l[2];for(let z=0;z<f;z++){const H=m[M+z];g[C++]=H}}}}return t.makeTensorInfo([h,c,u,f],o.dtype,g)}const b_={kernelName:zl,backendName:"cpu",kernelFunc:x_};function y_(n){const{inputs:e,backend:t,attrs:s}=n,{images:o,dy:r}=e,{alignCorners:i}=s;ie([r,o],"resizeNearestNeighborGrad");const a=ce(o.shape),l=ce(r.shape),[c,u,h,d]=o.shape,[,p,f]=r.shape,m=new Float32Array(c*u*h*d),g=t.data.get(r.dataId).values,x=[i&&p>1?u-1:u,i&&f>1?h-1:h],b=[i&&p>1?p-1:p,i&&f>1?f-1:f],w=x[0]/b[0],y=x[1]/b[1],C=1/w,v=1/y,N=Math.ceil(C)*2+2,T=Math.ceil(v)*2+2;for(let S=0;S<c;S++){const I=S*a[0];for(let $=0;$<u;$++){const R=I+$*a[1],O=Math.floor($*C),P=Math.floor(O-N/2);for(let M=0;M<h;M++){const z=R+M*a[2],H=Math.floor(M*v),U=Math.floor(H-T/2);for(let j=0;j<d;j++){let K=0;for(let X=0;X<N;X++){const Z=X+P;if(Z<0||Z>=p)continue;const J=I+Z*l[1],te=Z*w,ee=Math.min(u-1,i?Math.round(te):Math.floor(te));if($===ee)for(let re=0;re<T;re++){const le=re+U;if(le<0||le>=f)continue;const pe=J+le*l[2],de=le*y,xe=Math.min(h-1,i?Math.round(de):Math.floor(de));M===xe&&(K+=g[pe+j])}}m[z+j]=K}}}}return t.makeTensorInfo(o.shape,o.dtype,m)}const w_={kernelName:wh,backendName:"cpu",kernelFunc:y_};function C_(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{dims:r}=s;ie(o,"reverse");const i=o.shape.length,a=Ce(r,o.shape);if(i===0)return Vn({inputs:{x:o},backend:t});const l=new bt(o.shape,o.dtype),c=t.bufferSync(o);for(let u=0;u<l.size;u++){const h=l.indexToLoc(u),d=h.slice();a.forEach(p=>d[p]=o.shape[p]-1-d[p]),l.set(c.get(...d),...h)}return t.makeTensorInfo(l.shape,l.dtype,l.values)}const $_={kernelName:Wl,backendName:"cpu",kernelFunc:C_};const v_={kernelName:Th,backendName:"cpu",kernelFunc:({inputs:n,attrs:e,backend:t})=>{const{image:s}=n,{radians:o,fillValue:r,center:i}=e,a=t,l=$t(s.dtype,q(s.shape)),[c,u,h,d]=s.shape,[p,f]=dd(i,u,h),m=255,g=Math.sin(o),x=Math.cos(o),b=a.data.get(s.dataId).values;for(let y=0;y<c;y++){const C=y*h*u*d;for(let v=0;v<u;v++){const N=v*(h*d);for(let T=0;T<h;T++){const S=T*d;for(let I=0;I<d;I++){const $=[c,v,T,I],R=$[2],O=$[1];let P=(R-p)*x-(O-f)*g,M=(R-p)*g+(O-f)*x;P=Math.round(P+p),M=Math.round(M+f);let z=r;if(typeof r!="number"&&(I===3?z=m:z=r[I]),P>=0&&P<h&&M>=0&&M<u){const U=M*(h*d),j=P*d,K=C+U+j+I;z=b[K]}const H=C+N+S+I;l[H]=z}}}}return{dataId:a.write(l,s.shape,s.dtype),shape:s.shape,dtype:s.dtype}}};const I_=Fe(hi,n=>{const e=Math.floor(n);return n-e<.5?Math.floor(n):n-e>.5?Math.ceil(n):e%2===0?e:e+1}),k_={kernelName:hi,backendName:"cpu",kernelFunc:I_};function S_(n){const{inputs:e,backend:t,attrs:s}=n,{indices:o,updates:r}=e,{shape:i}=s,{sliceRank:a,numUpdates:l,sliceSize:c,strides:u,outputSize:h}=ho(r,o,i),d=!0,p=t.bufferSync(o),f=t.bufferSync(r),m=Us(p,f,i,h,c,l,a,u,0,d);return t.makeTensorInfo(i,m.dtype,m.values)}const N_={kernelName:Gm,backendName:"cpu",kernelFunc:S_};function T_(n,e){let t=0,s=n.length,o=0;for(;t<s;)o=Math.floor((t+s)/2),n[o]<e?t=o+1:s=o;return s}function E_(n,e){let t=0,s=n.length,o=0;for(;t<s;)o=Math.floor((t+s)/2),n[o]<=e?t=o+1:s=o;return s}function R_(n,e,t,s,o,r){const i=Ye("int32",t*o);for(let a=0;a<t;++a){const l=n.slice(a*s,(a+1)*s),c=a*o;for(let u=0;u<o;++u)i[c+u]=r==="left"?T_(l,e[u+c]):E_(l,e[u+c])}return i}function D_(n){const{inputs:e,backend:t,attrs:s}=n,{sortedSequence:o,values:r}=e,{side:i}=s,a=t.data.get(o.dataId).values,l=t.data.get(r.dataId).values,c=R_(a,l,o.shape[0],o.shape[1],r.shape[1],i);return t.makeTensorInfo(r.shape,"int32",c)}const A_={kernelName:jm,backendName:"cpu",kernelFunc:D_};function F_(n){const{inputs:e,backend:t}=n,{condition:s,t:o,e:r}=e;ie([s,o,r],"select");const i=s.shape.length,a=t.data.get(s.dataId).values,l=t.data.get(o.dataId).values,c=t.data.get(r.dataId).values,u=Gt(o.dtype,r.dtype),h=vt(q(o.shape),u);let d=0;const p=i===0||i>1||o.shape.length===1?1:q(o.shape.slice(1));for(let f=0;f<a.length;f++)for(let m=0;m<p;m++)a[f]===1?h[d++]=l[f]:h[d++]=c[f];return t.makeTensorInfo(o.shape,u,h)}const O_={kernelName:Ul,backendName:"cpu",kernelFunc:F_};const __=ac,L_=lc,M_=Fe(pi,n=>n>=0?L_*n:__*(Math.exp(n)-1)),P_={kernelName:pi,backendName:"cpu",kernelFunc:M_};const B_=Fe(gi,n=>n<0?-1:n>0?1:0),z_={kernelName:gi,backendName:"cpu",kernelFunc:B_};const V_=Fe(fi,n=>Math.sin(n)),W_={kernelName:fi,backendName:"cpu",kernelFunc:V_};const U_=Fe(mi,n=>Math.sinh(n)),G_={kernelName:mi,backendName:"cpu",kernelFunc:U_};const H_=11920928955078125e-23,Uf=Math.log(H_)+2,j_=Fe(bi,n=>{const e=n>-Uf,t=n<Uf,s=Math.exp(n);let o;return t?o=s:e?o=n:o=Math.log(1+s),o}),q_={kernelName:bi,backendName:"cpu",kernelFunc:j_};function K_(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{blockShape:r,paddings:i}=s;ie([o],"spaceToBatchND");const a=q(r),l=[[0,0]];l.push(...i);for(let v=1+r.length;v<o.shape.length;++v)l.push([0,0]);const c=py.kernelFunc({inputs:{x:o},backend:t,attrs:{paddings:l,constantValue:0}}),u=Fi(c.shape,r,a,!1),h=Oi(u.length,r.length,!1),d=_i(c.shape,r,a,!1),m=Ve({inputs:{x:c},backend:t,attrs:{shape:u}}),b=Bt({inputs:{x:m},backend:t,attrs:{perm:h}}),C=Ve({inputs:{x:b},backend:t,attrs:{shape:d}});return t.disposeIntermediateTensorInfo(c),t.disposeIntermediateTensorInfo(m),t.disposeIntermediateTensorInfo(b),C}const X_={kernelName:jl,backendName:"cpu",kernelFunc:K_};function Y_(n){const{inputs:e,backend:t}=n,{indices:s,values:o,denseShape:r,defaultValue:i}=e;if(r.shape.length!==1)throw new Error(`Dense shape must be a vector, saw:
        ${r.shape}`);if(s.shape.length!==2)throw new Error(`Indices must be a matrix, saw:
        ${s.shape}`);if(o.shape.length!==1)throw new Error(`Values must be a vector, saw:
        ${o.shape}`);if(i.shape.length!==0)throw new Error(`Default value must be a scalar, saw:
        ${i.shape}`);const a=t.data.get(s.dataId).values,l=t.data.get(o.dataId).values,c=t.data.get(r.dataId).values,u=t.data.get(i.dataId).values[0],[h,d,p,f,m]=B1(a,s.shape,s.dtype,l,o.dtype,c,u);return[t.makeTensorInfo(d,s.dtype,h),t.makeTensorInfo([d[0]],o.dtype,p),t.makeTensorInfo([f.length],"bool",new Uint8Array(f.map(g=>Number(g)))),t.makeTensorInfo([m.length],s.dtype,new Int32Array(m))]}const Z_={kernelName:qm,backendName:"cpu",kernelFunc:Y_};function J_(n){const{inputs:e,backend:t}=n,{inputIndices:s,inputShape:o,newShape:r}=e;if(s.shape.length!==2)throw new Error(`Input indices should be a matrix but received shape
        ${s.shape}`);if(o.shape.length!==1)throw new Error(`Input shape should be a vector but received shape
        ${o.shape}`);if(r.shape.length!==1)throw new Error(`Target shape should be a vector but received shape ${r.shape}`);const i=Array.from(t.data.get(o.dataId).values),a=t.data.get(s.dataId).values,l=Array.from(t.data.get(r.dataId).values),[c,u,h]=z1(a,s.shape,s.dtype,i,l);return[t.makeTensorInfo(u,s.dtype,c),t.makeTensorInfo([h.length],r.dtype,new Int32Array(h))]}const Q_={kernelName:Km,backendName:"cpu",kernelFunc:J_};function eL(n){const{inputs:e,backend:t}=n,{data:s,indices:o,segmentIds:r}=e;if(s.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(o.shape.length!==1)throw new Error(`Indices should be a vector but received shape
          ${o.shape}`);if(r.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
          ${r.shape}`);if(o.shape[0]!==r.shape[0])throw new Error("segmentIds and indices should have same size.");const i=t.data.get(s.dataId).values,a=t.data.get(o.dataId).values,l=t.data.get(r.dataId).values,[c,u]=ap(i,s.shape,s.dtype,a,l,!0);return t.makeTensorInfo(u,s.dtype,c)}const tL={kernelName:Xm,backendName:"cpu",kernelFunc:eL};function nL(n){const{inputs:e,backend:t}=n,{data:s,indices:o,segmentIds:r}=e;if(s.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(o.shape.length!==1)throw new Error(`Indices should be a vector but received shape
         ${o.shape}`);if(r.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
         ${r.shape}`);if(o.shape[0]!==r.shape[0])throw new Error("segmentIds and indices should have same size.");const i=t.data.get(s.dataId).values,a=t.data.get(o.dataId).values,l=t.data.get(r.dataId).values,[c,u]=ap(i,s.shape,s.dtype,a,l);return t.makeTensorInfo(u,s.dtype,c)}const sL={kernelName:Ym,backendName:"cpu",kernelFunc:nL};function oL(n){const{inputs:e,backend:t,attrs:s}=n,{sparseIndices:o,sparseValues:r,defaultValue:i}=e,{outputShape:a}=s,{sliceRank:l,numUpdates:c,sliceSize:u,strides:h,outputSize:d}=ho(r,o,a),p=!1,f=t.bufferSync(o);let m;switch(r.dtype){case"bool":{const g=t.bufferSync(r),x=!!t.data.get(i.dataId).values[0];m=Us(f,g,a,d,u,c,l,h,x,p);break}case"float32":{const g=t.bufferSync(r),x=t.data.get(i.dataId).values[0];m=Us(f,g,a,d,u,c,l,h,x,p);break}case"int32":{const g=t.bufferSync(r),x=t.data.get(i.dataId).values[0];m=Us(f,g,a,d,u,c,l,h,x,p);break}case"string":{const g=t.bufferSync(r),x=gs(t.data.get(i.dataId).values[0]);m=Us(f,g,a,d,u,c,l,h,x,p);break}default:throw new Error(`Unsupported type ${r.dtype}`)}return t.makeTensorInfo(a,m.dtype,m.values)}const rL={kernelName:Zm,backendName:"cpu",kernelFunc:oL};function iL(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{numOrSizeSplits:r,axis:i}=s,a=Ce(i,o.shape)[0],l=Nd(o,r,a),c=new Array(o.shape.length).fill(0),u=o.shape.slice();return l.map(h=>{const d=[...u];d[a]=h;const p=io({inputs:{x:o},backend:t,attrs:{begin:c,size:d}});return c[a]+=h,p})}const aL={kernelName:ql,backendName:"cpu",kernelFunc:iL};const lL={kernelName:$h,backendName:"cpu",kernelFunc:({inputs:n,backend:e})=>{const{x:t}=n,s=e;ie(t,"square");const o=s.data.get(t.dataId).values,r=new Float32Array(o.length);for(let a=0;a<o.length;++a){const l=o[a];r[a]=l*l}return{dataId:s.write(r,t.shape,t.dtype),shape:t.shape,dtype:t.dtype}}};const cL=Fe(ki,(n,e)=>{const t=e;return isNaN(n)?NaN:n>0?1:t.alpha}),uL={kernelName:ki,backendName:"cpu",kernelFunc:cL};function hL(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{begin:r,end:i,strides:a,beginMask:l,endMask:c,ellipsisMask:u,newAxisMask:h,shrinkAxisMask:d}=s;ie(o,"stridedSlice");const{finalShapeSparse:p,finalShape:f,isIdentity:m,sliceDim0:g,isSimpleSlice:x,begin:b,end:w,strides:y}=gx(o.shape,r,i,a,l,c,u,h,d);let C;if(m)C=Ve({inputs:{x:o},backend:t,attrs:{shape:f}});else if(g||x){k(o.shape.length>=1,()=>`Input must have rank at least 1, got: ${o.shape.length}`);const v=px(b,w,y),N=io({inputs:{x:o},backend:t,attrs:{begin:b,size:v}});C=Ve({inputs:{x:N},backend:t,attrs:{shape:f}}),t.disposeIntermediateTensorInfo(N)}else{const v=t.bufferSync(o),N=U1(p,v,y,b);C=t.makeTensorInfo(f,N.dtype,N.values)}return C}const dL={kernelName:Ih,backendName:"cpu",kernelFunc:hL};function pL(n){const{inputs:e,backend:t,attrs:s}=n,{separator:o,nGramWidths:r,leftPad:i,rightPad:a,padWidth:l,preserveShortSequences:c}=s,{data:u,dataSplits:h}=e,d=t.data.get(u.dataId).values,p=t.data.get(h.dataId).values,[f,m]=G1(d,p,o,r,i,a,l,c);return[t.makeTensorInfo([f.length],"string",f),t.makeTensorInfo(h.shape,"int32",m)]}const fL={kernelName:Jm,backendName:"cpu",kernelFunc:pL};function mL(n){const{inputs:e,backend:t,attrs:s}=n,{skipEmpty:o}=s,{input:r,delimiter:i}=e;if(r.dtype!=="string")throw new Error("Input must be of datatype string");if(r.shape.length!==1)throw new Error(`Input must be a vector, got shape: ${r.shape}`);if(i.shape.length!==0)throw new Error(`Delimiter must be a scalar, got shape: ${i.shape}`);const a=t.data.get(r.dataId).values,l=t.data.get(i.dataId).values[0],[c,u,h]=H1(a,l,o),d=u.length;return[t.makeTensorInfo([d,2],"int32",c),t.makeTensorInfo([d],"string",u),t.makeTensorInfo([2],"int32",new Int32Array(h))]}const gL={kernelName:Qm,backendName:"cpu",kernelFunc:mL};function xL(n){const{inputs:e,backend:t,attrs:s}=n,{numBuckets:o}=s,{input:r}=e;if(r.dtype!=="string")throw new Error("Input must be of datatype string");if(o<=0)throw new Error("Number of buckets must be at least 1");const i=t.data.get(r.dataId).values,a=j1(i,o);return t.makeTensorInfo(r.shape,"int32",a)}const bL={kernelName:eg,backendName:"cpu",kernelFunc:xL};const yL=Fe($i,n=>Math.tan(n)),wL={kernelName:$i,backendName:"cpu",kernelFunc:yL};const CL=Fe(vi,n=>Math.tanh(n)),$L={kernelName:vi,backendName:"cpu",kernelFunc:CL};function vL(n){const{inputs:e,backend:t}=n,{tensor:s,indices:o,updates:r}=e,{sliceRank:i,numUpdates:a,sliceSize:l,strides:c,outputSize:u}=ho(r,o,s.shape),h=!1,d=t.bufferSync(o),p=t.bufferSync(r),f=t.bufferSync(s),m=Us(d,p,s.shape,u,l,a,i,c,f,h);return t.makeTensorInfo(s.shape,m.dtype,m.values)}const IL={kernelName:Hm,backendName:"cpu",kernelFunc:vL};function kL(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{reps:r}=s;ie(o,"tile");const i=K1(t.bufferSync(o),r);return t.makeTensorInfo(i.shape,i.dtype,i.values)}const SL={kernelName:Ii,backendName:"cpu",kernelFunc:kL};function NL(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{k:r,sorted:i}=s;ie(o,"topk");const a=t.data.get(o.dataId).values,[l,c]=Y1(a,o.shape,o.dtype,r,i);return[t.makeTensorInfo(l.shape,l.dtype,l.values),t.makeTensorInfo(c.shape,c.dtype,c.values)]}const TL={kernelName:kh,backendName:"cpu",kernelFunc:NL};function EL(n){const{inputs:e,attrs:t,backend:s}=n,{image:o,transforms:r}=e,{interpolation:i,fillMode:a,fillValue:l,outputShape:c}=t,[u,h,d,p]=o.shape,[f,m]=c??[h,d],g=[u,f,m,p],x=ce(o.shape),b=x[0],w=x[1],y=x[2],C=ce(g),v=C[0],N=C[1],T=C[2],S=$t(o.dtype,q(g));S.fill(l);const I=s.data.get(o.dataId).values,$=s.data.get(r.dataId).values;for(let O=0;O<u;++O){const P=r.shape[0]===1?$:$.subarray(O*8,O*8+8);for(let M=0;M<f;++M)for(let z=0;z<m;++z)for(let H=0;H<p;++H){let U;const j=P[6]*z+P[7]*M+1;if(j===0)continue;const K=(P[0]*z+P[1]*M+P[2])/j,X=(P[3]*z+P[4]*M+P[5])/j,Z=Gf(K,d,a),J=Gf(X,h,a);switch(i){case"nearest":U=_L(I,h,d,b,w,y,O,J,Z,H,l);break;case"bilinear":U=LL(I,h,d,b,w,y,O,J,Z,H,l);break;default:throw new Error(`Error in Transform: Expect 'nearest' or 'bilinear', but got ${i}`)}const te=O*v+M*N+z*T+H;S[te]=U}return s.makeTensorInfo(g,o.dtype,S)}return{dataId:s.write(S,g,o.dtype),shape:o.shape,dtype:o.dtype}}const RL={kernelName:Sh,backendName:"cpu",kernelFunc:EL};function Gf(n,e,t){switch(t){case"reflect":return DL(n,e);case"wrap":return AL(n,e);case"nearest":return OL(n,e);default:return FL(n)}}function DL(n,e){let t=n;if(t<0)if(e<=1)t=0;else{const s=2*e;t<s&&(t=s*Math.trunc(-t/s)+t),t=t<-e?t+s:-t-1}else if(t>e-1)if(e<=1)t=0;else{const s=2*e;t-=s*Math.trunc(t/s),t>=e&&(t=s-t-1)}return _u(0,t,e-1)}function AL(n,e){let t=n;if(t<0)if(e<=1)t=0;else{const s=e-1;t+=e*(Math.trunc(-t/s)+1)}else if(t>e-1)if(e<=1)t=0;else{const s=e-1;t-=e*Math.trunc(t/s)}return _u(0,t,e-1)}function FL(n,e){return n}function OL(n,e){return _u(0,n,e-1)}function hr(n,e,t,s,o,r,i,a,l,c,u){const h=i*s+a*o+l*r+c;return 0<=a&&a<e&&0<=l&&l<t?n[h]:u}function _L(n,e,t,s,o,r,i,a,l,c,u){const h=Math.round(a),d=Math.round(l);return hr(n,e,t,s,o,r,i,h,d,c,u)}function LL(n,e,t,s,o,r,i,a,l,c,u){const h=Math.floor(a),d=Math.floor(l),p=h+1,f=d+1,m=(f-l)*hr(n,e,t,s,o,r,i,h,d,c,u)+(l-d)*hr(n,e,t,s,o,r,i,h,f,c,u),g=(f-l)*hr(n,e,t,s,o,r,i,p,d,c,u)+(l-d)*hr(n,e,t,s,o,r,i,p,f,c,u);return(p-a)*m+(a-h)*g}function ML(n){const{inputs:e,attrs:t,backend:s}=n,{axis:o}=t,{x:r}=e;ie(r,"unique");const i=s.data.get(r.dataId).values,{outputValues:a,outputShape:l,indices:c}=Z1(i,o,r.shape,r.dtype);return[s.makeTensorInfo(l,r.dtype,a),s.makeTensorInfo([c.length],"int32",c)]}const PL={kernelName:Nh,backendName:"cpu",kernelFunc:ML};function BL(n){const{inputs:e,backend:t,attrs:s}=n,{value:o}=e;let{axis:r}=s;r<0&&(r+=o.shape.length);const i=o.shape.length,a=o.shape[r],l=new Array(i-1);let c=0;for(let p=0;p<i;p++)p!==r&&(l[c++]=o.shape[p]);const u=new Array(i).fill(0),h=o.shape.slice();h[r]=1;const d=new Array(a);for(let p=0;p<d.length;p++){u[r]=p;const f=io({inputs:{x:o},backend:t,attrs:{begin:u,size:h}});d[p]=Ve({inputs:{x:f},backend:t,attrs:{shape:l}}),t.disposeIntermediateTensorInfo(f)}return d}const zL={kernelName:Xl,backendName:"cpu",kernelFunc:BL};function VL(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,segmentIds:r}=e,{numSegments:i}=s;ie(o,"unsortedSegmentSum");const a=o.shape.length,l=r.shape.length,c=[],u=[],h=a-l;let d=r;for(let f=0;f<h;++f){const m=ja({inputs:{input:d},backend:t,attrs:{dim:f+1}});d=m,u.push(m)}for(let f=0;f<i;++f){const m=vs(f,"int32"),g=t.makeTensorInfo([],"int32",m),x=d1({inputs:{a:g,b:d},backend:t}),b=Cs({inputs:{x},backend:t,attrs:{dtype:"float32"}}),w=yc({inputs:{a:b,b:o},backend:t}),y=Hi({inputs:{x:w},backend:t,attrs:{axis:0,keepDims:!1}});c.push(y),u.push(g),u.push(x),u.push(b),u.push(w),u.push(y)}const p=dy({inputs:c,backend:t,attrs:{axis:0}});return u.forEach(f=>t.disposeIntermediateTensorInfo(f)),p}const WL={kernelName:Yl,backendName:"cpu",kernelFunc:VL};const UL=[MD,xR,BD,VD,vR,UD,HD,qD,XD,ZD,QD,tA,sA,iA,lA,hA,pA,mA,xA,_D,yA,CA,vA,kR,kA,CR,NR,NA,bR,EA,DA,AA,OA,LA,PA,zA,WA,GA,jA,KA,YA,JA,eF,nF,sF,rF,aF,cF,uF,hF,dF,fF,xF,TD,yF,TR,NF,ER,TF,DR,OF,_F,MF,FR,_R,BF,VF,UF,HF,MR,BR,yR,qF,RA,XF,ZF,QF,ED,VR,UR,tO,HR,sO,iO,lO,hO,pO,mO,gO,qR,bO,wO,$O,IO,SO,TO,RO,XR,AO,_O,PO,ZR,QR,VO,GO,qO,tD,XO,ZO,JO,py,n_,DD,oD,o_,i_,l_,u_,wR,ku,d_,AD,FD,OD,f_,g_,b_,w_,$_,v_,k_,dD,N_,A_,O_,P_,fD,z_,W_,G_,mD,LO,q_,X_,Z_,Q_,tL,sL,rL,aL,bD,lL,wD,$D,uL,dL,fL,gL,bL,SD,mF,wL,$L,IL,SL,TL,RL,nD,PL,zL,WL,YO];for(const n of UL)ng(n);const zs={},sa={alpha:!1,antialias:!1,premultipliedAlpha:!1,preserveDrawingBuffer:!1,depth:!1,stencil:!1,failIfMajorPerformanceCaveat:!0};function GL(n,e){zs[n]=e}function vn(n,e){if(!(n in zs)||e!=null){const s=jL(n,e);if(s!==null)zs[n]=s;else return console.log("Could not get context for WebGL version",n),null}const t=zs[n];return t==null||t.isContextLost()?(delete zs[n],vn(n)):(t.disable(t.DEPTH_TEST),t.disable(t.STENCIL_TEST),t.disable(t.BLEND),t.disable(t.DITHER),t.disable(t.POLYGON_OFFSET_FILL),t.disable(t.SAMPLE_COVERAGE),t.enable(t.SCISSOR_TEST),t.enable(t.CULL_FACE),t.cullFace(t.BACK),zs[n])}function HL(n){if(!W().getBool("IS_SAFARI")&&typeof OffscreenCanvas<"u"&&n===2)return new OffscreenCanvas(300,150);if(typeof document<"u")return document.createElement("canvas");throw new Error("Cannot create a canvas in this context")}function jL(n,e){if(n!==1&&n!==2)throw new Error("Cannot get WebGL rendering context, WebGL is disabled.");const t=e??HL(n);return t.addEventListener("webglcontextlost",s=>{s.preventDefault(),delete zs[n]},!1),W().getBool("SOFTWARE_WEBGL_ENABLED")&&(sa.failIfMajorPerformanceCaveat=!1),n===1?t.getContext("webgl",sa)||t.getContext("experimental-webgl",sa):t.getContext("webgl2",sa)}var Sr;(function(n){n[n.DENSE=0]="DENSE",n[n.SHARED_BATCH=1]="SHARED_BATCH"})(Sr||(Sr={}));var Xt;(function(n){n[n.RENDER=0]="RENDER",n[n.UPLOAD=1]="UPLOAD",n[n.PIXELS=2]="PIXELS",n[n.DOWNLOAD=3]="DOWNLOAD"})(Xt||(Xt={}));var xt;(function(n){n[n.UNPACKED_FLOAT16=0]="UNPACKED_FLOAT16",n[n.UNPACKED_FLOAT32=1]="UNPACKED_FLOAT32",n[n.PACKED_4X1_UNSIGNED_BYTE=2]="PACKED_4X1_UNSIGNED_BYTE",n[n.PACKED_2X2_FLOAT32=3]="PACKED_2X2_FLOAT32",n[n.PACKED_2X2_FLOAT16=4]="PACKED_2X2_FLOAT16"})(xt||(xt={}));function ji(n,e){return[e,n]}function qL(n,e){return n*e}function oa(n){const e=q(n),t=Math.ceil(e/4);return Kc(t)}function Ko(n,e){return[Math.max(1,Math.ceil(e/2)),Math.max(1,Math.ceil(n/2))]}function KL(n,e){const[t,s]=Ko(n,e);return t*s*4}function dp(n,e){const t=n;let s,o,r,i,a,l,c,u,h,d;return W().getNumber("WEBGL_VERSION")===2?(s=t.R32F,o=t.R16F,r=t.RGBA16F,i=t.RGBA32F,a=t.RED,c=4,u=1,h=t.HALF_FLOAT,d=t.FLOAT,l=t.RGBA8):(s=n.RGBA,o=n.RGBA,r=n.RGBA,i=t.RGBA,a=n.RGBA,c=4,u=4,h=e!=null?e.HALF_FLOAT_OES:null,d=n.FLOAT,l=n.RGBA),{internalFormatFloat:s,internalFormatHalfFloat:o,internalFormatPackedHalfFloat:r,internalFormatPackedFloat:i,textureFormatFloat:a,downloadTextureFormat:l,downloadUnpackNumChannels:c,defaultNumChannels:u,textureTypeHalfFloat:h,textureTypeFloat:d}}function se(n,e){const t=e();return W().getBool("DEBUG")&&XL(n),t}function XL(n){const e=n.getError();if(e!==n.NO_ERROR)throw new Error("WebGL Error: "+QL(n,e))}const YL=596e-10,ZL=65504;function JL(n){return!!(W().getBool("WEBGL_RENDER_FLOAT32_ENABLED")||n===0||YL<Math.abs(n)&&Math.abs(n)<ZL)}function QL(n,e){switch(e){case n.NO_ERROR:return"NO_ERROR";case n.INVALID_ENUM:return"INVALID_ENUM";case n.INVALID_VALUE:return"INVALID_VALUE";case n.INVALID_OPERATION:return"INVALID_OPERATION";case n.INVALID_FRAMEBUFFER_OPERATION:return"INVALID_FRAMEBUFFER_OPERATION";case n.OUT_OF_MEMORY:return"OUT_OF_MEMORY";case n.CONTEXT_LOST_WEBGL:return"CONTEXT_LOST_WEBGL";default:return`Unknown error code ${e}`}}function ra(n,e){return ns(n,()=>n.getExtension(e),'Extension "'+e+'" not supported on this browser.')}function eM(n,e){const t=ns(n,()=>n.createShader(n.VERTEX_SHADER),"Unable to create vertex WebGLShader.");if(se(n,()=>n.shaderSource(t,e)),se(n,()=>n.compileShader(t)),n.getShaderParameter(t,n.COMPILE_STATUS)===!1)throw console.log(n.getShaderInfoLog(t)),new Error("Failed to compile vertex shader.");return t}function tM(n,e){const t=ns(n,()=>n.createShader(n.FRAGMENT_SHADER),"Unable to create fragment WebGLShader.");if(se(n,()=>n.shaderSource(t,e)),se(n,()=>n.compileShader(t)),W().get("ENGINE_COMPILE_ONLY"))return t;if(n.getShaderParameter(t,n.COMPILE_STATUS)===!1)throw fy(e,n.getShaderInfoLog(t)),new Error("Failed to compile fragment shader.");return t}const nM=/ERROR: [0-9]+:([0-9]+):/g;function fy(n,e){const t=nM.exec(e);if(t==null){console.log(`Couldn't parse line number in error: ${e}`),console.log(n);return}const s=+t[1],o=n.split(`
`),r=o.length.toString().length+2,i=o.map((h,d)=>Io((d+1).toString(),r)+h);let a=0;for(let h=0;h<i.length;h++)a=Math.max(i[h].length,a);const l=i.slice(0,s-1),c=i.slice(s-1,s),u=i.slice(s);console.log(l.join(`
`)),console.log(e.split(`
`)[0]),console.log(`%c ${Io(c[0],a)}`,"border:1px solid red; background-color:#e3d2d2; color:#a61717"),console.log(u.join(`
`))}function sM(n){return ns(n,()=>n.createProgram(),"Unable to create WebGLProgram.")}function oM(n,e){if(se(n,()=>n.linkProgram(e)),!W().get("ENGINE_COMPILE_ONLY")&&n.getProgramParameter(e,n.LINK_STATUS)===!1)throw console.log(n.getProgramInfoLog(e)),new Error("Failed to link vertex and fragment shaders.")}function zc(n,e){if(se(n,()=>n.validateProgram(e)),n.getProgramParameter(e,n.VALIDATE_STATUS)===!1)throw console.log(n.getProgramInfoLog(e)),new Error("Shader program validation failed.")}function rM(n,e){const t=ns(n,()=>n.createBuffer(),"Unable to create WebGLBuffer");return se(n,()=>n.bindBuffer(n.ARRAY_BUFFER,t)),se(n,()=>n.bufferData(n.ARRAY_BUFFER,e,n.STATIC_DRAW)),t}function iM(n,e){const t=ns(n,()=>n.createBuffer(),"Unable to create WebGLBuffer");return se(n,()=>n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t)),se(n,()=>n.bufferData(n.ELEMENT_ARRAY_BUFFER,e,n.STATIC_DRAW)),t}function aM(n){return ns(n,()=>n.createTexture(),"Unable to create WebGLTexture.")}function lM(n,e){const t=W().getNumber("WEBGL_MAX_TEXTURE_SIZE");if(n<=0||e<=0){const s=`[${n}x${e}]`;throw new Error("Requested texture size "+s+" is invalid.")}if(n>t||e>t){const s=`[${n}x${e}]`,o=`[${t}x${t}]`;throw new Error("Requested texture size "+s+" greater than WebGL maximum on this browser / GPU "+o+".")}}function cM(n){return ns(n,()=>n.createFramebuffer(),"Unable to create WebGLFramebuffer.")}function Hf(n,e,t,s,o,r,i){const a=n.getAttribLocation(e,t);return a===-1?!1:(se(n,()=>n.bindBuffer(n.ARRAY_BUFFER,s)),se(n,()=>n.vertexAttribPointer(a,o,n.FLOAT,!1,r,i)),se(n,()=>n.enableVertexAttribArray(a)),!0)}function uM(n,e,t){mM(n,t),se(n,()=>n.activeTexture(n.TEXTURE0+t)),se(n,()=>n.bindTexture(n.TEXTURE_2D,e))}function hM(n,e,t){return ns(n,()=>n.getUniformLocation(e,t),'uniform "'+t+'" not present in program.')}function dM(n,e,t){return n.getUniformLocation(e,t)}function pM(n,e,t,s){se(n,()=>uM(n,e,s)),se(n,()=>n.uniform1i(t,s))}function Vc(n,e,t){se(n,()=>n.bindFramebuffer(n.FRAMEBUFFER,t)),se(n,()=>n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,e,0))}function jf(n,e){se(n,()=>n.bindFramebuffer(n.FRAMEBUFFER,e)),se(n,()=>n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,null,0))}function ia(n){const e=n.checkFramebufferStatus(n.FRAMEBUFFER);if(e!==n.FRAMEBUFFER_COMPLETE)throw new Error("Error binding framebuffer: "+fM(n,e))}function fM(n,e){switch(e){case n.FRAMEBUFFER_INCOMPLETE_ATTACHMENT:return"FRAMEBUFFER_INCOMPLETE_ATTACHMENT";case n.FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT:return"FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT";case n.FRAMEBUFFER_INCOMPLETE_DIMENSIONS:return"FRAMEBUFFER_INCOMPLETE_DIMENSIONS";case n.FRAMEBUFFER_UNSUPPORTED:return"FRAMEBUFFER_UNSUPPORTED";default:return`unknown error ${e}`}}function ns(n,e,t){const s=se(n,()=>e());if(s==null)throw new Error(t);return s}function mM(n,e){const t=n.MAX_COMBINED_TEXTURE_IMAGE_UNITS-1,s=e+n.TEXTURE0;if(s<n.TEXTURE0||s>t){const o=`[gl.TEXTURE0, gl.TEXTURE${t}]`;throw new Error(`textureUnit must be in ${o}.`)}}function Po(n,e=2){return q(n.slice(0,n.length-e))}function Bo(n){if(n.length===0)throw Error("Cannot get rows and columns of an empty shape array.");return[n.length>1?n[n.length-2]:1,n[n.length-1]]}function aa(n){let e=[1,1,1];return n.length===0||n.length===1&&n[0]===1||(e=[Po(n),...Bo(n)]),e}function gM(n,e=!1){let t=W().getNumber("WEBGL_MAX_TEXTURE_SIZE"),s=W().getNumber("WEBGL_MAX_SIZE_FOR_NARROW_TEXTURE");s===1/0&&W().getBool("WEBGL_AUTO_SQUARIFY_NARROW_TEXTURE_SHAPE")&&(s=t/2),e&&(t=t*2,s=s*2,n=n.map((a,l)=>l>=n.length-2?Lu(n[l]):n[l]),n.length===1&&(n=[2,n[0]])),n.length!==2&&(n=$s(n).newShape);let o=q(n),r=null;n.length<=1&&o<=t?r=[1,o]:n.length===2&&n[0]<=t&&n[1]<=t?r=n:n.length===3&&n[0]*n[1]<=t&&n[2]<=t?r=[n[0]*n[1],n[2]]:n.length===3&&n[0]<=t&&n[1]*n[2]<=t?r=[n[0],n[1]*n[2]]:n.length===4&&n[0]*n[1]*n[2]<=t&&n[3]<=t?r=[n[0]*n[1]*n[2],n[3]]:n.length===4&&n[0]<=t&&n[1]*n[2]*n[3]<=t&&(r=[n[0],n[1]*n[2]*n[3]]);const i=r!=null&&Math.max(...r)>s&&Math.min(...r)<=(e?2:1)&&Math.min(...r)>0;if(r==null||i)if(e){const a=Po(n);let l=2,c=2;n.length&&([l,c]=Bo(n)),o=a*(l/2)*(c/2),r=Kc(o).map(u=>u*2)}else r=Kc(o);return r}function la(n){return n%2===0}function Ka(n,e){if(n=n.slice(-2),e=e.slice(-2),Re(n,e)||!n.length||!e.length||n[0]===0||n[1]===0||e[0]===0||e[1]===0)return!0;if(n.length!==e.length){const t=n[n.length-1],s=e[e.length-1];if(t===s||la(t)&&la(s)&&(n[0]===1||e[0]===1))return!0}return n[1]===e[1]&&la(n[0])&&la(e[0])}let Wc,Uc;function xM(n){if(Wc==null){const e=vn(n);Wc=e.getParameter(e.MAX_TEXTURE_SIZE)}return Wc}function bM(n){if(Uc==null){const e=vn(n);Uc=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS)}return Math.min(16,Uc)}function yM(n){if(n===0)return 0;let e;const t=vn(n);return rn(t,"EXT_disjoint_timer_query_webgl2")&&n===2?e=2:rn(t,"EXT_disjoint_timer_query")?e=1:e=0,e}function rn(n,e){return n.getExtension(e)!=null}function qf(n){try{if(vn(n)!=null)return!0}catch(e){return console.log("Error when getting WebGL context: ",e),!1}return!1}function wM(n){if(n===0)return!1;const e=vn(n);if(n===1){if(!rn(e,"OES_texture_float"))return!1}else if(!rn(e,"EXT_color_buffer_float"))return!1;return Nu(e)}function CM(n){if(n===0)return!1;const e=vn(n);if(n===1){if(!rn(e,"OES_texture_float")||!rn(e,"WEBGL_color_buffer_float"))return!1}else{if(rn(e,"EXT_color_buffer_float"))return Nu(e);const s="EXT_color_buffer_half_float";if(rn(e,s)){const o=e.getExtension(s);return $M(e,o)}return!1}return Nu(e)}function Nu(n){const e=dp(n),t=n.createTexture();n.bindTexture(n.TEXTURE_2D,t),n.texImage2D(n.TEXTURE_2D,0,e.internalFormatFloat,1,1,0,e.textureFormatFloat,e.textureTypeFloat,null);const r=n.createFramebuffer();n.bindFramebuffer(n.FRAMEBUFFER,r),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,t,0);const i=n.checkFramebufferStatus(n.FRAMEBUFFER)===n.FRAMEBUFFER_COMPLETE;return n.bindTexture(n.TEXTURE_2D,null),n.bindFramebuffer(n.FRAMEBUFFER,null),n.deleteTexture(t),n.deleteFramebuffer(r),i}function $M(n,e){const t=dp(n,e),s=n.createTexture();n.bindTexture(n.TEXTURE_2D,s),n.texImage2D(n.TEXTURE_2D,0,t.internalFormatHalfFloat,1,1,0,t.textureFormatFloat,t.textureTypeHalfFloat,null);const i=n.createFramebuffer();n.bindFramebuffer(n.FRAMEBUFFER,i),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,s,0);const a=n.checkFramebufferStatus(n.FRAMEBUFFER)===n.FRAMEBUFFER_COMPLETE;return n.bindTexture(n.TEXTURE_2D,null),n.bindFramebuffer(n.FRAMEBUFFER,null),n.deleteTexture(s),n.deleteFramebuffer(i),a}function vM(n){return n!==2?!1:vn(n).fenceSync!=null}function qi(n,e){Array.isArray(n)||(n=[n]),n.forEach(t=>{t!=null&&k(t.dtype!=="complex64",()=>`${e} does not support complex64 tensors in the WebGL backend.`)})}const ae=W();ae.registerFlag("HAS_WEBGL",()=>ae.getNumber("WEBGL_VERSION")>0);ae.registerFlag("WEBGL_VERSION",()=>qf(2)?2:qf(1)?1:0);ae.registerFlag("WEBGL_CHECK_NUMERICAL_PROBLEMS",()=>!1);ae.registerFlag("WEBGL_BUFFER_SUPPORTED",()=>ae.get("WEBGL_VERSION")===2);ae.registerFlag("WEBGL_CPU_FORWARD",()=>!0);ae.registerFlag("WEBGL_FORCE_F16_TEXTURES",()=>!1);ae.registerFlag("WEBGL_PACK",()=>ae.getBool("HAS_WEBGL"));ae.registerFlag("WEBGL_PACK_NORMALIZATION",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_CLIP",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_DEPTHWISECONV",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_BINARY_OPERATIONS",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_UNARY_OPERATIONS",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_ARRAY_OPERATIONS",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_IMAGE_OPERATIONS",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_REDUCE",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_LAZILY_UNPACK",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_CONV_IM2COL",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_PACK_CONV2DTRANSPOSE",()=>ae.getBool("WEBGL_PACK"));ae.registerFlag("WEBGL_MAX_TEXTURE_SIZE",()=>xM(ae.getNumber("WEBGL_VERSION")));ae.registerFlag("WEBGL_MAX_TEXTURES_IN_SHADER",()=>bM(ae.getNumber("WEBGL_VERSION")));ae.registerFlag("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION",()=>{const n=ae.getNumber("WEBGL_VERSION");return n===0?0:yM(n)});ae.registerFlag("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE",()=>ae.getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")>0&&!mg());ae.registerFlag("WEBGL_RENDER_FLOAT32_CAPABLE",()=>wM(ae.getNumber("WEBGL_VERSION")));ae.registerFlag("WEBGL_RENDER_FLOAT32_ENABLED",()=>ae.getBool("WEBGL_FORCE_F16_TEXTURES")?!1:ae.getBool("WEBGL_RENDER_FLOAT32_CAPABLE"));ae.registerFlag("WEBGL_DOWNLOAD_FLOAT_ENABLED",()=>CM(ae.getNumber("WEBGL_VERSION")));ae.registerFlag("WEBGL_FENCE_API_ENABLED",()=>vM(ae.getNumber("WEBGL_VERSION")));ae.registerFlag("WEBGL_SIZE_UPLOAD_UNIFORM",()=>ae.getBool("WEBGL_RENDER_FLOAT32_ENABLED")?4:0);ae.registerFlag("WEBGL_DELETE_TEXTURE_THRESHOLD",()=>-1,n=>{if(typeof n!="number")throw new Error(`WEBGL_DELETE_TEXTURE_THRESHOLD must be a number but got ${n}.`);if(n<0&&n!==-1)throw new Error(`WEBGL_DELETE_TEXTURE_THRESHOLD must be -1 (indicating never delete) or at least 0, but got ${n}.`)});ae.registerFlag("WEBGL_FLUSH_THRESHOLD",()=>mg()?1:-1,n=>{if(typeof n!="number")throw new Error(`WEBGL_FLUSH_THRESHOLD must be a number but got ${n}.`);if(n<0&&n!==-1)throw new Error(`WEBGL_FLUSH_THRESHOLD must be -1 (indicating never manual flush) or at least 0, but got ${n}.`)});ae.registerFlag("CPU_HANDOFF_SIZE_THRESHOLD",()=>128);ae.registerFlag("WEBGL_USE_SHAPES_UNIFORMS",()=>!1);ae.registerFlag("TOPK_LAST_DIM_CPU_HANDOFF_SIZE_THRESHOLD",()=>1e5);ae.registerFlag("TOPK_K_CPU_HANDOFF_THRESHOLD",()=>128);ae.registerFlag("WEBGL_EXP_CONV",()=>!1);ae.registerFlag("SOFTWARE_WEBGL_ENABLED",()=>ae.getBool("IS_TEST"));ae.registerFlag("WEBGL_MAX_SIZE_FOR_NARROW_TEXTURE",()=>1/0);ae.registerFlag("WEBGL_AUTO_SQUARIFY_NARROW_TEXTURE_SHAPE",()=>!1);ae.registerFlag("WEBGL2_ISNAN_CUSTOM",()=>!1);ae.registerFlag("ENGINE_COMPILE_ONLY",()=>!1);function Ft(){let n,e,t,s,o,r,i,a,l,c;return W().getNumber("WEBGL_VERSION")===2?(n="#version 300 es",e="in",t="out",s="in",o="texture",r="outputColor",i="out vec4 outputColor;",a=W().getBool("WEBGL2_ISNAN_CUSTOM")?`
      bool isnan_custom(float val) {
        uint floatToUint = floatBitsToUint(val);
        return (floatToUint & 0x7fffffffu) > 0x7f800000u;
      }

      bvec4 isnan_custom(vec4 val) {
        return bvec4(isnan_custom(val.x),
          isnan_custom(val.y), isnan_custom(val.z), isnan_custom(val.w));
      }

      #define isnan(value) isnan_custom(value)
    `:"",l="",c=`
      #define round(value) newRound(value)
      int newRound(float value) {
        return int(floor(value + 0.5));
      }

      ivec4 newRound(vec4 value) {
        return ivec4(floor(value + vec4(0.5)));
      }
    `):(n="",e="attribute",t="varying",s="varying",o="texture2D",r="gl_FragColor",i="",a=`
      #define isnan(value) isnan_custom(value)
      bool isnan_custom(float val) {
        return (val > 0. || val < 1. || val == 0.) ? false : true;
      }
      bvec4 isnan_custom(vec4 val) {
        return bvec4(isnan(val.x), isnan(val.y), isnan(val.z), isnan(val.w));
      }
    `,l=`
      uniform float INFINITY;

      bool isinf(float val) {
        return abs(val) == INFINITY;
      }
      bvec4 isinf(vec4 val) {
        return equal(abs(val), vec4(INFINITY));
      }
    `,c=`
      int round(float value) {
        return int(floor(value + 0.5));
      }

      ivec4 round(vec4 value) {
        return ivec4(floor(value + vec4(0.5)));
      }
    `),{version:n,attribute:e,varyingVs:t,varyingFs:s,texture2D:o,output:r,defineOutput:i,defineSpecialNaN:a,defineSpecialInf:l,defineRound:c}}function mo(n,e,t="index"){const s=ce(e);return s.map((o,r)=>{const i=`int ${n[r]} = ${t} / ${o}`,a=r===s.length-1?`int ${n[r+1]} = ${t} - ${n[r]} * ${o}`:`index -= ${n[r]} * ${o}`;return`${i}; ${a};`}).join("")}function wc(n,e,t="index"){const s=ce(e);return s.map((o,r)=>{const i=`int ${n[r]} = ${t} / outShapeStrides[${r}]`,a=r===s.length-1?`int ${n[r+1]} = ${t} - ${n[r]} * outShapeStrides[${r}]`:`index -= ${n[r]} * outShapeStrides[${r}]`;return`${i}; ${a};`}).join("")}function IM(n,e){const t=n.length,s=n.map(r=>`${e}[${r}]`),o=new Array(t-1);o[t-2]=s[t-1];for(let r=t-3;r>=0;--r)o[r]=`(${o[r+1]} * ${s[r+1]})`;return o}function kM(n,e,t="index"){const s=n.map((r,i)=>i),o=IM(s,e);return o.map((r,i)=>{const a=`int ${n[i]} = ${t} / ${o[i]}`,l=i===o.length-1?`int ${n[i+1]} = ${t} - ${n[i]} * ${o[i]}`:`index -= ${n[i]} * ${o[i]}`;return`${a}; ${l};`}).join("")}function pp(n){const e=ce(n).map(t=>t.toString());return`
  int getFlatIndex(ivec3 coords) {
    return coords.x * ${e[0]} + coords.y * ${e[1]} + coords.z;
  }
`}function fp(){return`
  int getFlatIndex(ivec3 coords) {
    return coords.x * outShapeStrides[0] + coords.y * outShapeStrides[1] + coords.z;
  }
`}const my=`
  const float FLOAT_MAX = 1.70141184e38;
  const float FLOAT_MIN = 1.17549435e-38;

  lowp vec4 encode_float(highp float v) {
    if (isnan(v)) {
      return vec4(255, 255, 255, 255);
    }

    highp float av = abs(v);

    if(av < FLOAT_MIN) {
      return vec4(0.0, 0.0, 0.0, 0.0);
    } else if(v > FLOAT_MAX) {
      return vec4(0.0, 0.0, 128.0, 127.0) / 255.0;
    } else if(v < -FLOAT_MAX) {
      return vec4(0.0, 0.0,  128.0, 255.0) / 255.0;
    }

    highp vec4 c = vec4(0,0,0,0);

    highp float e = floor(log2(av));
    highp float m = exp2(fract(log2(av))) - 1.0;

    c[2] = floor(128.0 * m);
    m -= c[2] / 128.0;
    c[1] = floor(32768.0 * m);
    m -= c[1] / 32768.0;
    c[0] = floor(8388608.0 * m);

    highp float ebias = e + 127.0;
    c[3] = floor(ebias / 2.0);
    ebias -= c[3] * 2.0;
    c[2] += floor(ebias) * 128.0;

    c[3] += 128.0 * step(0.0, -v);

    return c / 255.0;
  }
`;const{getBroadcastDims:gy}=f2;function SM(n,e,t){const s=[];if(n.forEach(p=>{const f=q(p.shapeInfo.logicalShape);if(p.shapeInfo.isUniform?s.push(`uniform float ${p.name}${f>1?`[${f}]`:""};`):(s.push(`uniform sampler2D ${p.name};`),s.push(`uniform int offset${p.name};`)),t.enableShapeUniforms){const{uniformShape:m}=mp(t.packedInputs,p.shapeInfo.logicalShape,p.shapeInfo.texShape);switch(m.length){case 1:s.push(`uniform int ${p.name}Shape;`);break;case 2:s.push(`uniform ivec2 ${p.name}Shape;`);break;case 3:s.push(`uniform ivec3 ${p.name}Shape;`);break;case 4:s.push(`uniform ivec4 ${p.name}Shape;`);break}s.push(`uniform ivec2 ${p.name}TexShape;`)}}),t.enableShapeUniforms){switch(e.logicalShape.length){case 1:s.push("uniform int outShape;");break;case 2:s.push("uniform ivec2 outShape;"),s.push("uniform int outShapeStrides;");break;case 3:s.push("uniform ivec3 outShape;"),s.push("uniform ivec2 outShapeStrides;");break;case 4:s.push("uniform ivec4 outShape;"),s.push("uniform ivec3 outShapeStrides;");break}s.push("uniform ivec2 outTexShape;")}t.customUniforms&&t.customUniforms.forEach(p=>{s.push(`uniform ${p.type} ${p.name}${p.arrayIndex?`[${p.arrayIndex}]`:""};`)});const o=s.join(`
`),r=n.map(p=>NM(p,e,t.packedInputs,t.enableShapeUniforms)).join(`
`),i=e.texShape,a=Ft(),l=RM(a);let c,u,h=FM(a);return e.isPacked?(c=TM(e.logicalShape,i,t.enableShapeUniforms),u=AM(a)):(c=EM(e.logicalShape,i,t.enableShapeUniforms),u=DM(a)),t.packedInputs&&(h+=MM),[h,l,u,o,c,r,t.userCode].join(`
`)}function Xo(n,e=!1){const t=n.shapeInfo.logicalShape;switch(t.length){case 0:return XM(n,e);case 1:return ZM(n,e);case 2:return QM(n,e);case 3:return t3(n,e);case 4:return s3(n,e);case 5:return o3(n);case 6:return r3(n);default:throw new Error(`${t.length}-D input sampling is not yet supported`)}}function xy(n,e){switch(n.shapeInfo.logicalShape.length){case 0:return KM(n);case 1:return YM(n,e);case 2:return JM(n,e);case 3:return e3(n,e);default:return n3(n,e)}}function NM(n,e,t=!1,s){let o="";t?o+=xy(n,s):o+=Xo(n,s);const r=n.shapeInfo.logicalShape,i=e.logicalShape;return r.length<=i.length&&(t?o+=i3(n,e):o+=a3(n,e)),o}function TM(n,e,t){switch(n.length){case 0:return by();case 1:return PM(n,e,t);case 2:return jM(n,e,t);case 3:return zM(n,e,t);default:return WM(n,e,t)}}function EM(n,e,t){switch(n.length){case 0:return by();case 1:return BM(n,e,t);case 2:return qM(n,e,t);case 3:return VM(n,e,t);case 4:return UM(n,e,t);case 5:return GM(n,e);case 6:return HM(n,e);default:throw new Error(`${n.length}-D output sampling is not yet supported`)}}function RM(n){return`
    float sampleTexture(sampler2D textureSampler, vec2 uv) {
      return ${n.texture2D}(textureSampler, uv).r;
    }
  `}function DM(n){return`
    void setOutput(float val) {
      ${n.output} = vec4(val, 0, 0, 0);
    }
  `}function AM(n){return`
    void setOutput(vec4 val) {
      ${n.output} = val;
    }
  `}function FM(n){return`${n.version}
    precision highp float;
    precision highp int;
    precision highp sampler2D;
    ${n.varyingFs} vec2 resultUV;
    ${n.defineOutput}
    const vec2 halfCR = vec2(0.5, 0.5);

    struct ivec5
    {
      int x;
      int y;
      int z;
      int w;
      int u;
    };

    struct ivec6
    {
      int x;
      int y;
      int z;
      int w;
      int u;
      int v;
    };

    uniform float NAN;
    ${n.defineSpecialNaN}
    ${n.defineSpecialInf}
    ${n.defineRound}

    int imod(int x, int y) {
      return x - y * (x / y);
    }

    int idiv(int a, int b, float sign) {
      int res = a / b;
      int mod = imod(a, b);
      if (sign < 0. && mod != 0) {
        res -= 1;
      }
      return res;
    }

    //Based on the work of Dave Hoskins
    //https://www.shadertoy.com/view/4djSRW
    #define HASHSCALE1 443.8975
    float random(float seed){
      vec2 p = resultUV * seed;
      vec3 p3  = fract(vec3(p.xyx) * HASHSCALE1);
      p3 += dot(p3, p3.yzx + 19.19);
      return fract((p3.x + p3.y) * p3.z);
    }

    ${OM}
    ${_M}
    ${LM}
  `}const OM=`
vec2 uvFromFlat(int texNumR, int texNumC, int index) {
  int texR = index / texNumC;
  int texC = index - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
vec2 packedUVfrom1D(int texNumR, int texNumC, int index) {
  int texelIndex = index / 2;
  int texR = texelIndex / texNumC;
  int texC = texelIndex - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
`,_M=`
vec2 packedUVfrom2D(int texelsInLogicalRow, int texNumR,
  int texNumC, int row, int col) {
  int texelIndex = (row / 2) * texelsInLogicalRow + (col / 2);
  int texR = texelIndex / texNumC;
  int texC = texelIndex - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
`,LM=`
vec2 packedUVfrom3D(int texNumR, int texNumC,
    int texelsInBatch, int texelsInLogicalRow, int b,
    int row, int col) {
  int index = b * texelsInBatch + (row / 2) * texelsInLogicalRow + (col / 2);
  int texR = index / texNumC;
  int texC = index - texR * texNumC;
  return (vec2(texC, texR) + halfCR) / vec2(texNumC, texNumR);
}
`,MM=`
  float getChannel(vec4 frag, vec2 innerDims) {
    vec2 modCoord = mod(innerDims, 2.);
    return modCoord.x == 0. ?
      (modCoord.y == 0. ? frag.r : frag.g) :
      (modCoord.y == 0. ? frag.b : frag.a);
  }
  float getChannel(vec4 frag, int dim) {
    float modCoord = mod(float(dim), 2.);
    return modCoord == 0. ? frag.r : frag.g;
  }
`;function by(){return`
    int getOutputCoords() {
      return 0;
    }
  `}function PM(n,e,t){const s=[Math.ceil(e[0]/2),Math.ceil(e[1]/2)];return s[0]===1?t?`
      int getOutputCoords() {
        return 2 * int(resultUV.x * ceil(float(outTexShape[1]) / 2.0));
      }
    `:`
      int getOutputCoords() {
        return 2 * int(resultUV.x * ${s[1]}.0);
      }
    `:s[1]===1?t?`
      int getOutputCoords() {
        return 2 * int(resultUV.y * ceil(float(outTexShape[0]) / 2.0));
      }
    `:`
      int getOutputCoords() {
        return 2 * int(resultUV.y * ${s[0]}.0);
      }
    `:t?`
    int getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));
      return 2 * (resTexRC.x * packedTexShape[1] + resTexRC.y);
    }
  `:`
    int getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${s[0]}, ${s[1]}));
      return 2 * (resTexRC.x * ${s[1]} + resTexRC.y);
    }
  `}function BM(n,e,t){return e[0]===1?t?`
      int getOutputCoords() {
        return int(resultUV.x * float(outTexShape[1]));
      }
    `:`
      int getOutputCoords() {
        return int(resultUV.x * ${e[1]}.0);
      }
    `:e[1]===1?t?`
      int getOutputCoords() {
        return int(resultUV.y * float(outTexShape[0]));
      }
    `:`
      int getOutputCoords() {
        return int(resultUV.y * ${e[0]}.0);
      }
    `:t?`
    int getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(outTexShape[0], outTexShape[1]));
      return resTexRC.x * outTexShape[1] + resTexRC.y;
    }
  `:`
    int getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${e[0]}, ${e[1]}));
      return resTexRC.x * ${e[1]} + resTexRC.y;
    }
  `}function zM(n,e,t){if(t)return`
    ivec3 getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      int texelsInLogicalRow = int(ceil(float(outShape[2]) / 2.0));
      int texelsInBatch = texelsInLogicalRow * int(ceil(float(outShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));
      int index = resTexRC.x * packedTexShape[1] + resTexRC.y;

      int b = index / texelsInBatch;
      index -= b * texelsInBatch;

      int r = 2 * (index / texelsInLogicalRow);
      int c = imod(index, texelsInLogicalRow) * 2;

      return ivec3(b, r, c);
    }
  `;const s=[Math.ceil(e[0]/2),Math.ceil(e[1]/2)],o=Math.ceil(n[2]/2),r=o*Math.ceil(n[1]/2);return`
    ivec3 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${s[0]}, ${s[1]}));
      int index = resTexRC.x * ${s[1]} + resTexRC.y;

      int b = index / ${r};
      index -= b * ${r};

      int r = 2 * (index / ${o});
      int c = imod(index, ${o}) * 2;

      return ivec3(b, r, c);
    }
  `}function VM(n,e,t){if(t)return`
  ivec3 getOutputCoords() {
    ivec2 resTexRC = ivec2(resultUV.yx *
                           vec2(outTexShape[0], outTexShape[1]));
    int index = resTexRC.x * outTexShape[1] + resTexRC.y;
    ${wc(["r","c","d"],n)}
    return ivec3(r, c, d);
  }
`;const s=mo(["r","c","d"],n);return`
    ivec3 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${e[0]}, ${e[1]}));
      int index = resTexRC.x * ${e[1]} + resTexRC.y;
      ${s}
      return ivec3(r, c, d);
    }
  `}function WM(n,e,t){if(t)return`
    ivec4 getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));
      int index = resTexRC.x * packedTexShape[1] + resTexRC.y;

      int texelsInLogicalRow = int(ceil(float(outShape[3]) / 2.0));
      int texelsInBatch = texelsInLogicalRow * int(ceil(float(outShape[2]) / 2.0));
      int texelsInBatchN = texelsInBatch * outShape[1];

      int b2 = index / texelsInBatchN;
      index -= b2 * texelsInBatchN;

      int b = index / texelsInBatch;
      index -= b * texelsInBatch;

      int r = 2 * (index / texelsInLogicalRow);
      int c = imod(index, texelsInLogicalRow) * 2;

      return ivec4(b2, b, r, c);
    }
  `;const s=[Math.ceil(e[0]/2),Math.ceil(e[1]/2)],o=Math.ceil(n[n.length-1]/2),r=o*Math.ceil(n[n.length-2]/2);let i=r,a="",l="b, r, c";for(let c=2;c<n.length-1;c++)i*=n[n.length-c-1],a=`
      int b${c} = index / ${i};
      index -= b${c} * ${i};
    `+a,l=`b${c}, `+l;return`
    ivec${n.length} getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${s[0]}, ${s[1]}));
      int index = resTexRC.x * ${s[1]} + resTexRC.y;

      ${a}

      int b = index / ${r};
      index -= b * ${r};

      int r = 2 * (index / ${o});
      int c = imod(index, ${o}) * 2;

      return ivec${n.length}(${l});
    }
  `}function UM(n,e,t){if(t)return`
    ivec4 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
        vec2(outTexShape[0], outTexShape[1]));
      int index = resTexRC.x * outTexShape[1] + resTexRC.y;
      ${wc(["r","c","d","d2"],n)}
      return ivec4(r, c, d, d2);
    }
  `;const s=mo(["r","c","d","d2"],n);return`
    ivec4 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
        vec2(${e[0]}, ${e[1]}));
      int index = resTexRC.x * ${e[1]} + resTexRC.y;
      ${s}
      return ivec4(r, c, d, d2);
    }
  `}function GM(n,e){const t=mo(["r","c","d","d2","d3"],n);return`
    ivec5 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx * vec2(${e[0]},
                             ${e[1]}));

      int index = resTexRC.x * ${e[1]} + resTexRC.y;

      ${t}

      ivec5 outShape = ivec5(r, c, d, d2, d3);
      return outShape;
    }
  `}function HM(n,e){const t=mo(["r","c","d","d2","d3","d4"],n);return`
    ivec6 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
        vec2(${e[0]}, ${e[1]}));
      int index = resTexRC.x * ${e[1]} + resTexRC.y;

      ${t}

      ivec6 result = ivec6(r, c, d, d2, d3, d4);
      return result;
    }
  `}function jM(n,e,t){const s=[Math.ceil(e[0]/2),Math.ceil(e[1]/2)];if(Re(n,e))return t?`
      ivec2 getOutputCoords() {
        ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
        return 2 * ivec2(resultUV.yx * vec2(packedTexShape[0], packedTexShape[1]));
      }
    `:`
      ivec2 getOutputCoords() {
        return 2 * ivec2(resultUV.yx * vec2(${s[0]}, ${s[1]}));
      }
    `;const o=Math.ceil(n[1]/2);return t?`
    ivec2 getOutputCoords() {
      ivec2 packedTexShape = ivec2(ceil(float(outTexShape[0]) / 2.0), ceil(float(outTexShape[1]) / 2.0));
      int texelsInLogicalRow = int(ceil(float(outShape[1]) / 2.0));
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(packedTexShape[0], packedTexShape[1]));

      int index = resTexRC.x * packedTexShape[1] + resTexRC.y;
      int r = 2 * (index / texelsInLogicalRow);
      int c = imod(index, texelsInLogicalRow) * 2;

      return ivec2(r, c);
    }
  `:`
    ivec2 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${s[0]}, ${s[1]}));

      int index = resTexRC.x * ${s[1]} + resTexRC.y;
      int r = 2 * (index / ${o});
      int c = imod(index, ${o}) * 2;

      return ivec2(r, c);
    }
  `}function qM(n,e,t){return Re(n,e)?t?`
      ivec2 getOutputCoords() {
        return ivec2(resultUV.yx * vec2(outTexShape[0], outTexShape[1]));
      }
    `:`
      ivec2 getOutputCoords() {
        return ivec2(resultUV.yx * vec2(${e[0]}, ${e[1]}));
      }
    `:n[1]===1?t?`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(outTexShape[0], outTexShape[1]));
        int index = resTexRC.x * outTexShape[1] + resTexRC.y;
        return ivec2(index, 0);
      }
    `:`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(${e[0]}, ${e[1]}));
        int index = resTexRC.x * ${e[1]} + resTexRC.y;
        return ivec2(index, 0);
      }
    `:n[0]===1?t?`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(outTexShape[0], outTexShape[1]));
        int index = resTexRC.x * outTexShape[1] + resTexRC.y;
        return ivec2(0, index);
      }
    `:`
      ivec2 getOutputCoords() {
        ivec2 resTexRC = ivec2(resultUV.yx *
                               vec2(${e[0]}, ${e[1]}));
        int index = resTexRC.x * ${e[1]} + resTexRC.y;
        return ivec2(0, index);
      }
    `:t?`
    ivec2 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(outTexShape[0], outTexShape[1]));
      int index = resTexRC.x * outTexShape[1] + resTexRC.y;
      int r = index / outShape[1];
      int c = index - r * outShape[1];
      return ivec2(r, c);
    }
  `:`
    ivec2 getOutputCoords() {
      ivec2 resTexRC = ivec2(resultUV.yx *
                             vec2(${e[0]}, ${e[1]}));
      int index = resTexRC.x * ${e[1]} + resTexRC.y;
      int r = index / ${n[1]};
      int c = index - r * ${n[1]};
      return ivec2(r, c);
    }
  `}function go(n){return`offset${n}`}function KM(n){const e=n.name,t="get"+e.charAt(0).toUpperCase()+e.slice(1),s=Ft();return`
    vec4 ${t}() {
      return ${s.texture2D}(${e}, halfCR);
    }
  `}function XM(n,e){const t=n.name,s="get"+t.charAt(0).toUpperCase()+t.slice(1);if(n.shapeInfo.isUniform)return`float ${s}() {return ${t};}`;const[o,r]=n.shapeInfo.texShape;if(o===1&&r===1)return`
      float ${s}() {
        return sampleTexture(${t}, halfCR);
      }
    `;const i=go(t);if(e)return`
    float ${s}() {
      vec2 uv = uvFromFlat(${t}TexShape[0], ${t}TexShape[1], ${i});
      return sampleTexture(${t}, uv);
    }
  `;const[a,l]=n.shapeInfo.texShape;return`
    float ${s}() {
      vec2 uv = uvFromFlat(${a}, ${l}, ${i});
      return sampleTexture(${t}, uv);
    }
  `}function YM(n,e){const t=n.name,s="get"+t.charAt(0).toUpperCase()+t.slice(1),o=n.shapeInfo.texShape,r=Ft();if(e)return`
    vec4 ${s}(int index) {
      ivec2 packedTexShape = ivec2(ceil(float(${t}TexShape[0]) / 2.0), ceil(float(${t}TexShape[1]) / 2.0));
      vec2 uv = packedUVfrom1D(
        packedTexShape[0], packedTexShape[1], index);
      return ${r.texture2D}(${t}, uv);
    }
  `;const i=[Math.ceil(o[0]/2),Math.ceil(o[1]/2)];return`
    vec4 ${s}(int index) {
      vec2 uv = packedUVfrom1D(
        ${i[0]}, ${i[1]}, index);
      return ${r.texture2D}(${t}, uv);
    }
  `}function ZM(n,e){const t=n.name,s="get"+t.charAt(0).toUpperCase()+t.slice(1);if(n.shapeInfo.isUniform)return`
      float ${s}(int index) {
        ${Yo(n)}
      }
    `;const o=n.shapeInfo.texShape,r=o[0],i=o[1];if(i===1&&r===1)return`
      float ${s}(int index) {
        return sampleTexture(${t}, halfCR);
      }
    `;const a=go(t);return i===1?e?`
      float ${s}(int index) {
        vec2 uv = vec2(0.5, (float(index + ${a}) + 0.5) / float(${t}TexShape[0]));
        return sampleTexture(${t}, uv);
      }
    `:`
      float ${s}(int index) {
        vec2 uv = vec2(0.5, (float(index + ${a}) + 0.5) / ${r}.0);
        return sampleTexture(${t}, uv);
      }
    `:r===1?e?`
      float ${s}(int index) {
        vec2 uv = vec2((float(index + ${a}) + 0.5) / float(${t}TexShape[1]), 0.5);
        return sampleTexture(${t}, uv);
      }
    `:`
      float ${s}(int index) {
        vec2 uv = vec2((float(index + ${a}) + 0.5) / ${i}.0, 0.5);
        return sampleTexture(${t}, uv);
      }
    `:e?`
    float ${s}(int index) {
      vec2 uv = uvFromFlat(${t}TexShape[0], ${t}TexShape[1], index + ${a});
      return sampleTexture(${t}, uv);
    }
  `:`
    float ${s}(int index) {
      vec2 uv = uvFromFlat(${r}, ${i}, index + ${a});
      return sampleTexture(${t}, uv);
    }
  `}function JM(n,e){const t=n.shapeInfo.logicalShape,s=n.name,o="get"+s.charAt(0).toUpperCase()+s.slice(1),r=n.shapeInfo.texShape,i=r[0],a=r[1],l=Ft();if(r!=null&&Re(t,r))return e?`
      vec4 ${o}(int row, int col) {
        vec2 uv = (vec2(col, row) + halfCR) / vec2(${s}TexShape[1], ${s}TexShape[0]);

        return ${l.texture2D}(${s}, uv);
      }
    `:`
      vec4 ${o}(int row, int col) {
        vec2 uv = (vec2(col, row) + halfCR) / vec2(${a}.0, ${i}.0);

        return ${l.texture2D}(${s}, uv);
      }
    `;if(e)return`
    vec4 ${o}(int row, int col) {
      ivec2 packedTexShape = ivec2(ceil(float(${s}TexShape[0]) / 2.0), ceil(float(${s}TexShape[1]) / 2.0));
      int valuesPerRow = int(ceil(float(${s}Shape[1]) / 2.0));
      vec2 uv = packedUVfrom2D(valuesPerRow, packedTexShape[0], packedTexShape[1], row, col);
      return ${l.texture2D}(${s}, uv);
    }
  `;const c=[Math.ceil(r[0]/2),Math.ceil(r[1]/2)],u=Math.ceil(t[1]/2);return`
    vec4 ${o}(int row, int col) {
      vec2 uv = packedUVfrom2D(${u}, ${c[0]}, ${c[1]}, row, col);
      return ${l.texture2D}(${s}, uv);
    }
  `}function QM(n,e){const t=n.shapeInfo.logicalShape,s=n.name,o="get"+s.charAt(0).toUpperCase()+s.slice(1),r=n.shapeInfo.texShape;if(r!=null&&Re(t,r)){if(e)return`
      float ${o}(int row, int col) {
        vec2 uv = (vec2(col, row) + halfCR) / vec2(${s}TexShape[1], ${s}TexShape[0]);
        return sampleTexture(${s}, uv);
      }
    `;const d=r[0],p=r[1];return`
    float ${o}(int row, int col) {
      vec2 uv = (vec2(col, row) + halfCR) / vec2(${p}.0, ${d}.0);
      return sampleTexture(${s}, uv);
    }
  `}const{newShape:i,keptDims:a}=$s(t),l=i;if(l.length<t.length){const d=Zo(n,l),p=["row","col"];return`
      ${Xo(d,e)}
      float ${o}(int row, int col) {
        return ${o}(${Jo(p,a)});
      }
    `}if(n.shapeInfo.isUniform)return`
      float ${o}(int row, int col) {
        int index = round(dot(vec2(row, col), vec2(${t[1]}, 1)));
        ${Yo(n)}
      }
    `;const c=r[0],u=r[1],h=go(s);return u===1?e?`
      float ${o}(int row, int col) {
        float index = dot(vec3(row, col, ${h}), vec3(${s}Shape[1], 1, 1));
        vec2 uv = vec2(0.5, (index + 0.5) / float(${s}TexShape[0]));
        return sampleTexture(${s}, uv);
      }
    `:`
    float ${o}(int row, int col) {
      float index = dot(vec3(row, col, ${h}), vec3(${t[1]}, 1, 1));
      vec2 uv = vec2(0.5, (index + 0.5) / ${c}.0);
      return sampleTexture(${s}, uv);
    }
  `:c===1?e?`
      float ${o}(int row, int col) {
        float index = dot(vec3(row, col, ${h}), vec3(${s}Shape[1], 1, 1));
        vec2 uv = vec2((index + 0.5) / float(${s}TexShape[1]), 0.5);
        return sampleTexture(${s}, uv);
      }
    `:`
    float ${o}(int row, int col) {
      float index = dot(vec3(row, col, ${h}), vec3(${t[1]}, 1, 1));
      vec2 uv = vec2((index + 0.5) / ${u}.0, 0.5);
      return sampleTexture(${s}, uv);
    }
  `:e?`
      float ${o}(int row, int col) {
        // Explicitly use integer operations as dot() only works on floats.
        int index = row * ${s}Shape[1] + col + ${h};
        vec2 uv = uvFromFlat(${s}TexShape[0], ${s}TexShape[1], index);
        return sampleTexture(${s}, uv);
      }
    `:`
  float ${o}(int row, int col) {
    // Explicitly use integer operations as dot() only works on floats.
    int index = row * ${t[1]} + col + ${h};
    vec2 uv = uvFromFlat(${c}, ${u}, index);
    return sampleTexture(${s}, uv);
  }
`}function e3(n,e){const t=n.shapeInfo.logicalShape,s=n.name,o="get"+s.charAt(0).toUpperCase()+s.slice(1),r=n.shapeInfo.texShape,i=[Math.ceil(r[0]/2),Math.ceil(r[1]/2)];if(t[0]===1){const d=t.slice(1),p=[1,2],f=Zo(n,d),m=["b","row","col"];return`
        ${xy(f,e)}
        vec4 ${o}(int b, int row, int col) {
          return ${o}(${Jo(m,p)});
        }
      `}const a=Ft();if(e)return`
    vec4 ${o}(int b, int row, int col) {
      ivec2 packedTexShape = ivec2(ceil(float(${s}TexShape[0]) / 2.0), ceil(float(${s}TexShape[1]) / 2.0));
      int valuesPerRow = int(ceil(float(${s}Shape[2]) / 2.0));
      int texelsInBatch = valuesPerRow * int(ceil(float(${s}Shape[1]) / 2.0));
      vec2 uv = packedUVfrom3D(
        packedTexShape[0], packedTexShape[1], texelsInBatch, valuesPerRow, b, row, col);
      return ${a.texture2D}(${s}, uv);
    }
  `;const l=i[0],c=i[1],u=Math.ceil(t[2]/2),h=u*Math.ceil(t[1]/2);return`
    vec4 ${o}(int b, int row, int col) {
      vec2 uv = packedUVfrom3D(
        ${l}, ${c}, ${h}, ${u}, b, row, col);
      return ${a.texture2D}(${s}, uv);
    }
  `}function t3(n,e){const t=n.shapeInfo.logicalShape,s=n.name,o="get"+s.charAt(0).toUpperCase()+s.slice(1),r=t[1]*t[2],i=t[2],{newShape:a,keptDims:l}=$s(t),c=a;if(c.length<t.length){const m=Zo(n,c),g=["row","col","depth"];return`
        ${Xo(m,e)}
        float ${o}(int row, int col, int depth) {
          return ${o}(${Jo(g,l)});
        }
      `}if(n.shapeInfo.isUniform)return`
      float ${o}(int row, int col, int depth) {
        int index = round(dot(vec3(row, col, depth),
                          vec3(${r}, ${i}, 1)));
        ${Yo(n)}
      }
    `;const u=n.shapeInfo.texShape,h=u[0],d=u[1],p=n.shapeInfo.flatOffset;if(d===r&&p==null)return e?`
      float ${o}(int row, int col, int depth) {
        int stride1 = ${s}Shape[2];
        float texR = float(row);
        float texC = dot(vec2(col, depth), vec2(stride1, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${s}TexShape[1], ${s}TexShape[0]);
        return sampleTexture(${s}, uv);
      }
    `:`
        float ${o}(int row, int col, int depth) {
          float texR = float(row);
          float texC = dot(vec2(col, depth), vec2(${i}, 1));
          vec2 uv = (vec2(texC, texR) + halfCR) /
                     vec2(${d}.0, ${h}.0);
          return sampleTexture(${s}, uv);
        }
      `;if(d===i&&p==null)return e?`
      float ${o}(int row, int col, int depth) {
        float texR = dot(vec2(row, col), vec2(${s}Shape[1], 1));
        float texC = float(depth);
        vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${s}TexShape[1], ${s}TexShape[0]);
        return sampleTexture(${s}, uv);
      }
    `:`
    float ${o}(int row, int col, int depth) {
      float texR = dot(vec2(row, col), vec2(${t[1]}, 1));
      float texC = float(depth);
      vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${d}.0, ${h}.0);
      return sampleTexture(${s}, uv);
    }
  `;const f=go(s);return e?`
    float ${o}(int row, int col, int depth) {
      // Explicitly use integer operations as dot() only works on floats.
      int stride0 = ${s}Shape[1] * ${s}Shape[2];
      int stride1 = ${s}Shape[2];
      int index = row * stride0 + col * stride1 + depth + ${f};
      vec2 uv = uvFromFlat(${s}TexShape[0], ${s}TexShape[1], index);
      return sampleTexture(${s}, uv);
    }
    `:`
      float ${o}(int row, int col, int depth) {
        // Explicitly use integer operations as dot() only works on floats.
        int index = row * ${r} + col * ${i} + depth + ${f};
        vec2 uv = uvFromFlat(${h}, ${d}, index);
        return sampleTexture(${s}, uv);
      }
  `}function n3(n,e){const t=n.name,s="get"+t.charAt(0).toUpperCase()+t.slice(1),o=Ft();if(e)return`
    vec4 ${s}(int b2, int b, int row, int col) {
      int valuesPerRow = int(ceil(float(${t}Shape[3]) / 2.0));
      int texelsInBatch = valuesPerRow * int(ceil(float(${t}Shape[2]) / 2.0));
      int index = b * texelsInBatch + (row / 2) * valuesPerRow + (col / 2);
      texelsInBatch *= ${t}Shape[1];
      index = b2 * texelsInBatch + index;
      ivec2 packedTexShape = ivec2(ceil(float(${t}TexShape[0]) / 2.0), ceil(float(${t}TexShape[1]) / 2.0));
      int texR = index / packedTexShape[1];
      int texC = index - texR * packedTexShape[1];
      vec2 uv = (vec2(texC, texR) + halfCR) / vec2(packedTexShape[1], packedTexShape[0]); return ${o.texture2D}(${t}, uv);
    }
  `;const r=n.shapeInfo.logicalShape,i=r.length,a=n.shapeInfo.texShape,l=[Math.ceil(a[0]/2),Math.ceil(a[1]/2)],c=l[0],u=l[1],h=Math.ceil(r[i-1]/2);let d=h*Math.ceil(r[i-2]/2),p="int b, int row, int col",f=`b * ${d} + (row / 2) * ${h} + (col / 2)`;for(let m=2;m<i-1;m++)p=`int b${m}, `+p,d*=r[i-m-1],f=`b${m} * ${d} + `+f;return`
    vec4 ${s}(${p}) {
      int index = ${f};
      int texR = index / ${u};
      int texC = index - texR * ${u};
      vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${u}, ${c});
      return ${o.texture2D}(${t}, uv);
    }
  `}function s3(n,e){const t=n.shapeInfo.logicalShape,s=n.name,o="get"+s.charAt(0).toUpperCase()+s.slice(1),r=t[3],i=t[2]*r,a=t[1]*i,{newShape:l,keptDims:c}=$s(t);if(l.length<t.length){const b=Zo(n,l),w=["row","col","depth","depth2"];return`
      ${Xo(b,e)}
      float ${o}(int row, int col, int depth, int depth2) {
        return ${o}(${Jo(w,c)});
      }
    `}if(n.shapeInfo.isUniform)return`
      float ${o}(int row, int col, int depth, int depth2) {
        int index = round(dot(vec4(row, col, depth, depth2),
                          vec4(${a}, ${i}, ${r}, 1)));
        ${Yo(n)}
      }
    `;const u=n.shapeInfo.flatOffset,h=n.shapeInfo.texShape,d=h[0],p=h[1],f=`int stride2 = ${s}Shape[3];`,m=`int stride1 = ${s}Shape[2] * stride2;`,g=`int stride0 = ${s}Shape[1] * stride1;`;if(p===a&&u==null)return e?`
      float ${o}(int row, int col, int depth, int depth2) {
        ${f}
        ${m}
        float texR = float(row);
        float texC =
            dot(vec3(col, depth, depth2),
                vec3(stride1, stride2, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${s}TexShape[1], ${s}TexShape[0]);
        return sampleTexture(${s}, uv);
      }
    `:`
      float ${o}(int row, int col, int depth, int depth2) {
        float texR = float(row);
        float texC =
            dot(vec3(col, depth, depth2),
                vec3(${i}, ${r}, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${p}.0, ${d}.0);
        return sampleTexture(${s}, uv);
      }
    `;if(p===r&&u==null)return e?`
      float ${o}(int row, int col, int depth, int depth2) {
        float texR = dot(vec3(row, col, depth),
                         vec3(${s}Shape[1] * ${s}Shape[2], ${s}Shape[2], 1));
        float texC = float(depth2);
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${s}TexShape[1], ${s}TexShape[0]);
        return sampleTexture(${s}, uv);
      }
    `:`
      float ${o}(int row, int col, int depth, int depth2) {
        float texR = dot(vec3(row, col, depth),
                         vec3(${t[1]*t[2]}, ${t[2]}, 1));
        float texC = float(depth2);
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${p}.0, ${d}.0);
        return sampleTexture(${s}, uv);
      }
    `;const x=go(s);return e?`
    float ${o}(int row, int col, int depth, int depth2) {
      // Explicitly use integer operations as dot() only works on floats.
      ${f}
      ${m}
      ${g}
      int index = row * stride0 + col * stride1 +
          depth * stride2 + depth2;
      vec2 uv = uvFromFlat(${s}TexShape[0], ${s}TexShape[1], index + ${x});
      return sampleTexture(${s}, uv);
    }
  `:`
    float ${o}(int row, int col, int depth, int depth2) {
      // Explicitly use integer operations as dot() only works on floats.
      int index = row * ${a} + col * ${i} +
          depth * ${r} + depth2;
      vec2 uv = uvFromFlat(${d}, ${p}, index + ${x});
      return sampleTexture(${s}, uv);
    }
  `}function o3(n){const e=n.shapeInfo.logicalShape,t=n.name,s="get"+t.charAt(0).toUpperCase()+t.slice(1),o=e[4],r=e[3]*o,i=e[2]*r,a=e[1]*i,{newShape:l,keptDims:c}=$s(e);if(l.length<e.length){const m=Zo(n,l),g=["row","col","depth","depth2","depth3"];return`
      ${Xo(m)}
      float ${s}(int row, int col, int depth, int depth2, int depth3) {
        return ${s}(${Jo(g,c)});
      }
    `}if(n.shapeInfo.isUniform)return`
      float ${s}(int row, int col, int depth, int depth2, int depth3) {
        float index = dot(
          vec4(row, col, depth, depth2),
          vec4(${a}, ${i}, ${r}, ${o})) +
          depth3;
        ${Yo(n)}
      }
    `;const u=n.shapeInfo.flatOffset,h=n.shapeInfo.texShape,d=h[0],p=h[1];if(p===a&&u==null)return`
      float ${s}(int row, int col, int depth, int depth2, int depth3) {
        int texR = row;
        float texC = dot(vec4(col, depth, depth2, depth3),
                         vec4(${i}, ${r}, ${o}, 1));
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${p}.0, ${d}.0);
        return sampleTexture(${t}, uv);
      }
    `;if(p===o&&u==null)return`
      float ${s}(int row, int col, int depth, int depth2, int depth3) {
        float texR = dot(
          vec4(row, col, depth, depth2),
          vec4(${e[1]*e[2]*e[3]},
               ${e[2]*e[3]}, ${e[3]}, 1));
        int texC = depth3;
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${p}.0, ${d}.0);
        return sampleTexture(${t}, uv);
      }
    `;const f=go(t);return`
    float ${s}(int row, int col, int depth, int depth2, int depth3) {
      // Explicitly use integer operations as dot() only works on floats.
      int index = row * ${a} + col * ${i} + depth * ${r} +
          depth2 * ${o} + depth3 + ${f};
      vec2 uv = uvFromFlat(${d}, ${p}, index);
      return sampleTexture(${t}, uv);
    }
  `}function r3(n){const e=n.shapeInfo.logicalShape,t=n.name,s="get"+t.charAt(0).toUpperCase()+t.slice(1),{newShape:o,keptDims:r}=$s(e);if(o.length<e.length){const g=Zo(n,o),x=["row","col","depth","depth2","depth3","depth4"];return`
      ${Xo(g)}
      float ${s}(int row, int col, int depth,
                    int depth2, int depth3, int depth4) {
        return ${s}(${Jo(x,r)});
      }
    `}const i=e[5],a=e[4]*i,l=e[3]*a,c=e[2]*l,u=e[1]*c;if(n.shapeInfo.isUniform)return`
      float ${s}(int row, int col, int depth,
                  int depth2, int depth3, int depth4) {
        int index = round(dot(
          vec4(row, col, depth, depth2),
          vec4(${u}, ${c}, ${l}, ${a})) +
          dot(
            vec2(depth3, depth4),
            vec2(${i}, 1)));
        ${Yo(n)}
      }
    `;const h=n.shapeInfo.flatOffset,d=n.shapeInfo.texShape,p=d[0],f=d[1];if(f===u&&h==null)return`
      float ${s}(int row, int col, int depth,
                    int depth2, int depth3, int depth4) {
        int texR = row;
        float texC = dot(vec4(col, depth, depth2, depth3),
          vec4(${c}, ${l}, ${a}, ${i})) +
               float(depth4);
        vec2 uv = (vec2(texC, texR) + halfCR) /
                   vec2(${f}.0, ${p}.0);
        return sampleTexture(${t}, uv);
      }
    `;if(f===i&&h==null)return`
      float ${s}(int row, int col, int depth,
                    int depth2, int depth3, int depth4) {
        float texR = dot(vec4(row, col, depth, depth2),
          vec4(${e[1]*e[2]*e[3]*e[4]},
               ${e[2]*e[3]*e[4]},
               ${e[3]*e[4]},
               ${e[4]})) + float(depth3);
        int texC = depth4;
        vec2 uv = (vec2(texC, texR) + halfCR) /
                  vec2(${f}.0, ${p}.0);
        return sampleTexture(${t}, uv);
      }
    `;const m=go(t);return`
    float ${s}(int row, int col, int depth,
                  int depth2, int depth3, int depth4) {
      // Explicitly use integer operations as dot() only works on floats.
      int index = row * ${u} + col * ${c} + depth * ${l} +
          depth2 * ${a} + depth3 * ${i} + depth4 + ${m};
      vec2 uv = uvFromFlat(${p}, ${f}, index);
      return sampleTexture(${t}, uv);
    }
  `}function Yo(n){const e=n.name,t=q(n.shapeInfo.logicalShape);return t<2?`return ${e};`:`
    for (int i = 0; i < ${t}; i++) {
      if (i == index) {
        return ${e}[i];
      }
    }
  `}function i3(n,e){const t=n.name,s=t.charAt(0).toUpperCase()+t.slice(1),o="get"+s+"AtOutCoords",r=n.shapeInfo.logicalShape.length,i=e.logicalShape.length,a=gy(n.shapeInfo.logicalShape,e.logicalShape),l=_e(i),c=i-r;let u;const h=["x","y","z","w","u","v"];r===0?u="":i<2&&a.length>=1?u="coords = 0;":u=a.map(b=>`coords.${h[b+c]} = 0;`).join(`
`);let d="";i<2&&r>0?d="coords":d=n.shapeInfo.logicalShape.map((b,w)=>`coords.${h[w+c]}`).join(", ");let p="return outputValue;";const m=q(n.shapeInfo.logicalShape)===1,x=q(e.logicalShape)===1;if(r===1&&!m&&!x)p=`
      return vec4(outputValue.xy, outputValue.xy);
    `;else if(m&&!x)i===1?p=`
        return vec4(outputValue.x, outputValue.x, 0., 0.);
      `:p=`
        return vec4(outputValue.x);
      `;else if(a.length){const b=r-2,w=r-1;a.indexOf(b)>-1&&a.indexOf(w)>-1?p="return vec4(outputValue.x);":a.indexOf(b)>-1?p="return vec4(outputValue.x, outputValue.y, outputValue.x, outputValue.y);":a.indexOf(w)>-1&&(p="return vec4(outputValue.xx, outputValue.zz);")}return`
    vec4 ${o}() {
      ${l} coords = getOutputCoords();
      ${u}
      vec4 outputValue = get${s}(${d});
      ${p}
    }
  `}function a3(n,e){const t=n.name,s=t.charAt(0).toUpperCase()+t.slice(1),o="get"+s+"AtOutCoords",r=e.texShape,i=n.shapeInfo.texShape,a=n.shapeInfo.logicalShape.length,l=e.logicalShape.length;if(!n.shapeInfo.isUniform&&a===l&&n.shapeInfo.flatOffset==null&&Re(i,r))return`
      float ${o}() {
        return sampleTexture(${t}, resultUV);
      }
    `;const c=_e(l),u=gy(n.shapeInfo.logicalShape,e.logicalShape),h=l-a;let d;const p=["x","y","z","w","u","v"];a===0?d="":l<2&&u.length>=1?d="coords = 0;":d=u.map(m=>`coords.${p[m+h]} = 0;`).join(`
`);let f="";return l<2&&a>0?f="coords":f=n.shapeInfo.logicalShape.map((m,g)=>`coords.${p[g+h]}`).join(", "),`
    float ${o}() {
      ${c} coords = getOutputCoords();
      ${d}
      return get${s}(${f});
    }
  `}function _e(n){if(n<=1)return"int";if(n===2)return"ivec2";if(n===3)return"ivec3";if(n===4)return"ivec4";if(n===5)return"ivec5";if(n===6)return"ivec6";throw Error(`GPU for rank ${n} is not yet supported`)}function mp(n,e,t){const{newShape:s,keptDims:o}=$s(e),r=e.length,i=n&&r===3&&e[0]===1,a=i?e.slice(1):s,l=!n&&r>1&&!Re(e,t)&&s.length<r||i;return{useSqueezeShape:l,uniformShape:l?a:e,keptDims:o}}function Zo(n,e){const t=JSON.parse(JSON.stringify(n));return t.shapeInfo.logicalShape=e,t}function Jo(n,e){return e.map(t=>n[t]).join(", ")}function l3(n,e,t,s){const o=t.map((u,h)=>{const d={logicalShape:u.shape,texShape:u.isUniform?null:u.texData.texShape,isUniform:u.isUniform,isPacked:u.isUniform?!1:u.texData.isPacked,flatOffset:null};return u.texData!=null&&u.texData.slice!=null&&u.texData.slice.flatOffset>0&&(d.flatOffset=u.texData.slice.flatOffset),{name:e.variableNames[h],shapeInfo:d}}),r=o.map(u=>u.shapeInfo),i={logicalShape:s.shape,texShape:s.texData.texShape,isUniform:!1,isPacked:s.texData.isPacked,flatOffset:null},a=SM(o,i,e),l=tM(n.gl,a),c=n.createProgram(l);return W().get("ENGINE_COMPILE_ONLY")?{program:e,fragmentShader:l,source:a,webGLProgram:c,inShapeInfos:r,outShapeInfo:i,variablesLocations:null,customUniformLocations:null,infLoc:null,nanLoc:null,outShapeLocation:null,outShapeStridesLocation:null,outTexShapeLocation:null}:(n.buildVao(c),Object.assign({program:e,fragmentShader:l,source:a,webGLProgram:c,inShapeInfos:r,outShapeInfo:i},yy(n,e,c)))}function yy(n,e,t){const s=[],o=[];let r,i,a,l=null,c=null;c=n.getUniformLocation(t,"NAN",!1),W().getNumber("WEBGL_VERSION")===1&&(l=n.getUniformLocation(t,"INFINITY",!1));const u=!1;for(const h of e.variableNames){const d={name:h,uniform:n.getUniformLocation(t,h,u),offset:n.getUniformLocation(t,`offset${h}`,u)};e.enableShapeUniforms&&(d.shape=n.getUniformLocation(t,`${h}Shape`,u),d.texShape=n.getUniformLocation(t,`${h}TexShape`,u)),s.push(d)}if(e.enableShapeUniforms&&(r=n.getUniformLocation(t,"outShape",u),a=n.getUniformLocation(t,"outShapeStrides",u),i=n.getUniformLocation(t,"outTexShape",u)),e.customUniforms)for(const h of e.customUniforms)o.push(n.getUniformLocation(t,h.name,u));return{variablesLocations:s,customUniformLocations:o,infLoc:l,nanLoc:c,outShapeLocation:r,outShapeStridesLocation:a,outTexShapeLocation:i}}function Kf(n,e){if(n.length!==e.length)throw Error(`Binary was compiled with ${n.length} inputs, but was executed with ${e.length} inputs`);n.forEach((t,s)=>{const o=t.logicalShape,r=e[s],i=r.shape;if(!Re(o,i))throw Error(`Binary was compiled with different shapes than the current args. Shapes ${o} and ${i} must match`);if(t.isUniform&&r.isUniform)return;const a=t.texShape,l=r.isUniform?null:r.texData.texShape;if(!Re(a,l))throw Error(`Binary was compiled with different texture shapes than the current args. Shape ${a} and ${l} must match`)})}function c3(n,e,t,s,o){e.program.enableShapeUniforms||(Kf(e.inShapeInfos,t),Kf([e.outShapeInfo],[s]));const r=s.texData.texture,i=s.texData.texShape;s.texData.isPacked?n.setOutputPackedMatrixTexture(r.texture,i[0],i[1]):n.setOutputMatrixTexture(r.texture,i[0],i[1]),n.setProgram(e.webGLProgram),n.bindVertexArray(e.webGLProgram.vao),W().getNumber("WEBGL_VERSION")===1&&e.infLoc!==null&&n.gl.uniform1f(e.infLoc,1/0),e.nanLoc!==null&&n.gl.uniform1f(e.nanLoc,NaN);for(let l=0;l<t.length;++l){const c=t[l],{uniform:u,offset:h,shape:d,texShape:p}=e.variablesLocations[l];if(d){const{uniformShape:f}=mp(e.program.packedInputs,c.shape,c.texData.texShape);switch(f.length){case 1:n.gl.uniform1iv(d,new Int32Array(f));break;case 2:n.gl.uniform2iv(d,new Int32Array(f));break;case 3:n.gl.uniform3iv(d,new Int32Array(f));break;case 4:n.gl.uniform4iv(d,new Int32Array(f));break}}if(p&&n.gl.uniform2i(p,c.texData.texShape[0],c.texData.texShape[1]),u!=null){if(c.isUniform){if(q(c.shape)<2)n.gl.uniform1f(u,c.uniformValues[0]);else{let f=c.uniformValues;f instanceof Float32Array||(f=new Float32Array(f)),n.gl.uniform1fv(u,f)}continue}c.texData.slice!=null&&h!=null&&n.gl.uniform1i(h,c.texData.slice.flatOffset),n.setInputMatrixTexture(c.texData.texture.texture,u,l)}}const a=e.outShapeLocation;if(a)switch(s.shape.length){case 1:n.gl.uniform1iv(a,new Int32Array(s.shape));break;case 2:n.gl.uniform2iv(a,new Int32Array(s.shape));break;case 3:n.gl.uniform3iv(a,new Int32Array(s.shape));break;case 4:n.gl.uniform4iv(a,new Int32Array(s.shape));break}if(e.outShapeStridesLocation){const l=ce(s.shape);switch(s.shape.length){case 2:n.gl.uniform1iv(e.outShapeStridesLocation,new Int32Array(l));break;case 3:n.gl.uniform2iv(e.outShapeStridesLocation,new Int32Array(l));break;case 4:n.gl.uniform3iv(e.outShapeStridesLocation,new Int32Array(l));break}}if(e.outTexShapeLocation&&n.gl.uniform2i(e.outTexShapeLocation,s.texData.texShape[0],s.texData.texShape[1]),e.program.customUniforms&&o)for(let l=0;l<e.program.customUniforms.length;++l){const c=e.program.customUniforms[l],u=e.customUniformLocations[l],h=o[l];if(c.type==="float")n.gl.uniform1fv(u,h);else if(c.type==="vec2")n.gl.uniform2fv(u,h);else if(c.type==="vec3")n.gl.uniform3fv(u,h);else if(c.type==="vec4")n.gl.uniform4fv(u,h);else if(c.type==="int")n.gl.uniform1iv(u,h);else if(c.type==="ivec2")n.gl.uniform2iv(u,h);else if(c.type==="ivec3")n.gl.uniform3iv(u,h);else if(c.type==="ivec4")n.gl.uniform4iv(u,h);else throw Error(`uniform type ${c.type} is not supported yet.`)}n.executeProgram()}function u3(n,e,t){let s="";e.concat(t).forEach(i=>{const a=i.texData!=null&&i.texData.slice!=null&&i.texData.slice.flatOffset>0;if(n.enableShapeUniforms&&!i.isUniform){const l=i.texData.texShape,{useSqueezeShape:c,uniformShape:u,keptDims:h}=mp(n.packedInputs,i.shape,l);let d="",p="",f="";if(u.length===1&&n.packedInputs){const C=[Math.ceil(l[0]/2),Math.ceil(l[1]/2)];d=`${C[0]>1}_${C[1]>1}`}else if(u.length===2&&!n.packedInputs)p=`${u[0]>1}_${u[1]>1}`;else if(u.length>2&&!n.packedInputs){const C=ce(u);f=`${C[0]===l[1]}_${C[C.length-1]===l[1]}`}const m=i.shape.length,g=u.length===2&&Re(i.shape,l),x=q(i.shape)===1,b=Ao(i.shape,t.shape),w=!n.packedInputs&&m===t.shape.length&&Re(l,t.texData.texShape),y=n.packedInputs||u.length>2?"":`${l[0]>1}_${l[1]>1}`;s+=`${m}_${w}_${c?h:""}_${u.length}_${x}_${b}_${g}_${d}_${p}_${f}_${y}_${a}`}else{const l=i.isUniform?"uniform":i.texData.texShape;s+=`${i.shape}_${l}_${a}`}});const o=n.userCode;let r=n.constructor.name;return r+="_"+s+"_"+o+`${W().getNumber("WEBGL_VERSION")}`,r}function Nt(n){return W().getBool("WEBGL_USE_SHAPES_UNIFORMS")&&n<=4}class h3{constructor(e){this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0,this.outPackingScheme=Sr.DENSE,this.customUniforms=[{name:"texShape",type:"ivec2"}];const t=Ft();this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length),this.userCode=`
      ivec3 outCoordsFromFlatIndex(int index) {
        ${this.enableShapeUniforms?wc(["r","c","d"],e):mo(["r","c","d"],e)}
        return ivec3(r, c, d);
      }

      void main() {
        ivec2 resTexRC = ivec2(resultUV.yx * vec2(texShape[0], texShape[1]));
        int index = 4 * (resTexRC.x * texShape[1] + resTexRC.y);

        vec4 result = vec4(0.);

        for (int i=0; i<4; i++) {
          int flatIndex = index + i;
          ivec3 rc = outCoordsFromFlatIndex(flatIndex);
          result[i] = getA(rc.x, rc.y, rc.z);
        }

        ${t.output} = result;
      }
    `}}class d3{constructor(e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outPackingScheme=Sr.DENSE,this.customUniforms=[{name:"texShape",type:"ivec2"}];const t=Ft();this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length),this.userCode=`
      ivec3 outCoordsFromFlatIndex(int index) {
        ${this.enableShapeUniforms?wc(["r","c","d"],e):mo(["r","c","d"],e)}
        return ivec3(r, c, d);
      }

      void main() {
        ivec2 resTexRC = ivec2(resultUV.yx * vec2(texShape[0], texShape[1]));
        int index = 4 * (resTexRC.x * texShape[1] + resTexRC.y);

        vec4 result = vec4(0.);

        for (int i=0; i<4; i++) {
          int flatIndex = index + i;
          ivec3 rc = outCoordsFromFlatIndex(flatIndex);
          result[i] = getChannel(getA(rc.x, rc.y, rc.z), vec2(rc.y, rc.z));
        }

        ${t.output} = result;
      }
    `}}class p3{constructor(e){this.variableNames=["A"],this.outTexUsage=Xt.DOWNLOAD;const t=Ft();this.outputShape=e,this.userCode=`
      ${my}

      void main() {
        float x = getAAtOutCoords();
        ${t.output} = encode_float(x);
      }
    `}}class f3{constructor(e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!1,this.outTexUsage=Xt.DOWNLOAD;const t=Ft();this.outputShape=e,this.userCode=`
      ${my}

      void main() {
        ivec3 coords = getOutputCoords();
        float x = getChannel(getAAtOutCoords(), vec2(coords.y, coords.z));
        ${t.output} = encode_float(x);
      }
    `}}const m3={R:0,G:1,B:2,A:3};class Xf{constructor(e,t=!1,s="RGBA"){this.variableNames=["A"],this.customUniforms=[{name:"texShape",type:"ivec2"}];const o=Ft();this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length);let r="result";t&&(r="floor(result * 255. + 0.5)");let i="";for(let a=0;a<s.length;a++){const l=s[a];i+=`
          if(offset == ${a}) {
            result = values[${m3[l]}];
          }`}this.userCode=`
      ${this.enableShapeUniforms?fp():pp(e)}

      void main() {
        ivec3 coords = getOutputCoords();
        int flatIndex = getFlatIndex(coords);
        float result = 0.;
        int offset = imod(flatIndex, ${s.length});

        flatIndex = idiv(flatIndex, ${s.length}, 1.);

        int r = flatIndex / texShape[1];
        if (r < texShape[0]) {
          int c = imod(flatIndex, texShape[1]);
          vec2 uv = (vec2(c, r) + halfCR) / vec2(texShape[1], texShape[0]);
          vec4 values = ${o.texture2D}(A, uv);
          ${i}
        }
        ${o.output} = vec4(${r}, 0., 0., 0.);
      }
    `}}class g3{constructor(e,t=!1){this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0,this.customUniforms=[{name:"texShape",type:"ivec2"}];const s=Ft();this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length);let o="",r="result";t&&(r="floor(result * 255. + 0.5)");for(let i=0;i<=1;i++)for(let a=0;a<=1;a++){const l=i*2+a;o+=`
          localCoords = coords;
          if(localCoords[2] + ${a} < ${this.enableShapeUniforms?"outShape[2]":`${e[2]}`}) {
          localCoords[2] += ${a};
          if (localCoords[1] + ${i} < ${this.enableShapeUniforms?"outShape[1]":`${e[1]}`}) {
            localCoords[1] += ${i};

            flatIndex = getFlatIndex(localCoords);
            offset = imod(flatIndex, 4);

            flatIndex = idiv(flatIndex, 4, 1.);

            int r = flatIndex / texShape[1];
            int c = imod(flatIndex, texShape[1]);
            vec2 uv = (vec2(c, r) + halfCR) / vec2(texShape[1], texShape[0]);
            values = ${s.texture2D}(A, uv);

            if (offset == 0) {
              result[${l}] = values[0];
            } else if (offset == 1) {
              result[${l}] = values[1];
            } else if (offset == 2) {
              result[${l}] = values[2];
            } else {
              result[${l}] = values[3];
            }
          }
        }
        `}this.userCode=`
        ${this.enableShapeUniforms?fp():pp(e)}

        void main() {
          ivec3 coords = getOutputCoords();

          vec4 result = vec4(0.);
          int flatIndex, r, c, offset;
          ivec3 localCoords;
          vec2 uv;
          vec4 values;

          ${o}

          ${s.output} = ${r};
        }
    `}}function x3(n){const e=Ft(),t=`${e.version}
    precision highp float;
    ${e.attribute} vec3 clipSpacePos;
    ${e.attribute} vec2 uv;
    ${e.varyingVs} vec2 resultUV;

    void main() {
      gl_Position = vec4(clipSpacePos, 1);
      resultUV = uv;
    }`;return eM(n,t)}function b3(n){const e=new Float32Array([-1,1,0,0,1,-1,-1,0,0,0,1,1,0,1,1,1,-1,0,1,0]);return rM(n,e)}function y3(n){const e=new Uint16Array([0,1,2,2,1,3]);return iM(n,e)}function Ki(n,e,t,s,o,r){lM(e,t);const i=aM(n),a=n.TEXTURE_2D;return se(n,()=>n.bindTexture(a,i)),se(n,()=>n.texParameteri(a,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE)),se(n,()=>n.texParameteri(a,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)),se(n,()=>n.texParameteri(a,n.TEXTURE_MIN_FILTER,n.NEAREST)),se(n,()=>n.texParameteri(a,n.TEXTURE_MAG_FILTER,n.NEAREST)),W().getNumber("WEBGL_VERSION")===1?se(n,()=>n.texImage2D(a,0,s,e,t,0,o,r,null)):se(n,()=>n.texStorage2D(a,1,s,e,t)),se(n,()=>n.bindTexture(n.TEXTURE_2D,null)),{texture:i,texShape:[t,e]}}function wy(n){return n.internalFormatFloat}function w3(n,e,t,s){const[o,r]=ji(e,t);return Ki(n,o,r,wy(s),s.textureFormatFloat,n.FLOAT)}function Cy(n){return n.internalFormatHalfFloat}function C3(n,e,t,s){const[o,r]=ji(e,t);return Ki(n,o,r,Cy(s),s.textureFormatFloat,s.textureTypeHalfFloat)}function $y(n){return n.downloadTextureFormat}function $3(n,e,t,s){const[o,r]=ji(e,t);return Ki(n,o,r,$y(s),n.RGBA,n.UNSIGNED_BYTE)}function vy(n){return n.internalFormatPackedFloat}function v3(n,e,t,s){const[o,r]=Ko(e,t);return Ki(n,o,r,vy(s),n.RGBA,n.FLOAT)}function Iy(n){return n.internalFormatPackedHalfFloat}function I3(n,e,t,s){const[o,r]=Ko(e,t);return Ki(n,o,r,Iy(s),n.RGBA,s.textureTypeHalfFloat)}function k3(n,e,t){return se(n,()=>n.bindBuffer(n.ARRAY_BUFFER,t)),Hf(n,e,"clipSpacePos",t,3,20,0)&&Hf(n,e,"uv",t,2,20,12)}function S3(n,e,t,s,o,r){se(n,()=>n.bindTexture(n.TEXTURE_2D,e));let i,a,l;o instanceof Uint8Array?(i=new Uint8Array(t*s*4),a=n.UNSIGNED_BYTE,l=n.RGBA):(i=new Float32Array(t*s*4),a=n.FLOAT,l=r.internalFormatPackedFloat),i.set(o),W().getNumber("WEBGL_VERSION")===2?se(n,()=>n.texSubImage2D(n.TEXTURE_2D,0,0,0,t,s,n.RGBA,a,i)):se(n,()=>n.texImage2D(n.TEXTURE_2D,0,l,t,s,0,n.RGBA,a,i)),se(n,()=>n.bindTexture(n.TEXTURE_2D,null))}function N3(n,e,t){se(n,()=>n.bindTexture(n.TEXTURE_2D,e)),t.data instanceof Uint8Array?W().getNumber("WEBGL_VERSION")===2?se(n,()=>n.texSubImage2D(n.TEXTURE_2D,0,0,0,t.width,t.height,n.RGBA,n.UNSIGNED_BYTE,t.data)):se(n,()=>n.texImage2D(n.TEXTURE_2D,0,n.RGBA,t.width,t.height,0,n.RGBA,n.UNSIGNED_BYTE,t.data)):W().getNumber("WEBGL_VERSION")===2?se(n,()=>n.texSubImage2D(n.TEXTURE_2D,0,0,0,n.RGBA,n.UNSIGNED_BYTE,t)):se(n,()=>n.texImage2D(n.TEXTURE_2D,0,n.RGBA,n.RGBA,n.UNSIGNED_BYTE,t)),se(n,()=>n.bindTexture(n.TEXTURE_2D,null))}function T3(n,e,t,s){const o=n.createBuffer();se(n,()=>n.bindBuffer(n.PIXEL_PACK_BUFFER,o));const a=4*4*e*t;return se(n,()=>n.bufferData(n.PIXEL_PACK_BUFFER,a,n.STREAM_READ)),se(n,()=>n.readPixels(0,0,t,e,n.RGBA,n.FLOAT,0)),se(n,()=>n.bindBuffer(n.PIXEL_PACK_BUFFER,null)),o}function E3(n,e,t){const s=n,o=new Float32Array(t);return s.bindBuffer(s.PIXEL_PACK_BUFFER,e),s.getBufferSubData(s.PIXEL_PACK_BUFFER,0,o),s.bindBuffer(s.PIXEL_PACK_BUFFER,null),o}function R3(n,e,t,s){const[o,r]=ji(e,t),i=4,a=new Uint8Array(qL(e*t,i));return se(n,()=>n.readPixels(0,0,o,r,s.downloadTextureFormat,n.UNSIGNED_BYTE,a)),new Float32Array(a.buffer)}function D3(n,e,t,s,o,r,i,a){const l=n,c=new Float32Array(KL(r,i));return l.bindBuffer(l.PIXEL_PACK_BUFFER,e),l.getBufferSubData(l.PIXEL_PACK_BUFFER,0,c),l.bindBuffer(l.PIXEL_PACK_BUFFER,null),c}function A3(n,e,t){const s=new Float32Array(e*t*4);return se(n,()=>n.readPixels(0,0,t,e,n.RGBA,n.FLOAT,s)),s}class Gc{constructor(e){this.outputTexture=null,this.program=null,this.disposed=!1,this.itemsToPoll=[];const t=W().getNumber("WEBGL_VERSION");if(e!=null?(this.gl=e,GL(t,e)):this.gl=vn(t),e=this.gl,W().getNumber("WEBGL_VERSION")===2){const r=e;this.createVertexArray=()=>se(r,()=>r.createVertexArray()),this.bindVertexArray=i=>se(r,()=>r.bindVertexArray(i)),this.deleteVertexArray=i=>se(r,()=>r.deleteVertexArray(i)),this.getVertexArray=()=>se(r,()=>r.getParameter(r.VERTEX_ARRAY_BINDING))}else if(e!=null){const r=e.getExtension("OES_vertex_array_object");if(r==null)throw new Error("All WebGL1 implementations are expected to offer OES_vertex_array_object.");this.createVertexArray=()=>se(e,()=>r.createVertexArrayOES()),this.bindVertexArray=i=>se(e,()=>r.bindVertexArrayOES(i)),this.deleteVertexArray=i=>se(e,()=>r.deleteVertexArrayOES(i)),this.getVertexArray=()=>se(e,()=>e.getParameter(r.VERTEX_ARRAY_BINDING_OES))}let s="WEBGL_color_buffer_float";const o="EXT_color_buffer_half_float";if(this.parallelCompilationExtension=this.gl.getExtension("KHR_parallel_shader_compile"),W().getNumber("WEBGL_VERSION")===1){const r="OES_texture_float",i="OES_texture_half_float";if(this.textureFloatExtension=ra(this.gl,r),rn(this.gl,i))this.textureHalfFloatExtension=ra(this.gl,i);else if(W().get("WEBGL_FORCE_F16_TEXTURES"))throw new Error("GL context does not support half float textures, yet the environment flag WEBGL_FORCE_F16_TEXTURES is set to true.");if(this.colorBufferFloatExtension=this.gl.getExtension(s),rn(this.gl,o))this.colorBufferHalfFloatExtension=ra(this.gl,o);else if(W().get("WEBGL_FORCE_F16_TEXTURES"))throw new Error("GL context does not support color renderable half floats, yet the environment flag WEBGL_FORCE_F16_TEXTURES is set to true.")}else if(s="EXT_color_buffer_float",rn(this.gl,s))this.colorBufferFloatExtension=this.gl.getExtension(s);else if(rn(this.gl,o))this.colorBufferHalfFloatExtension=this.gl.getExtension(o);else throw new Error("GL context does not support color renderable floats");this.vertexBuffer=b3(this.gl),this.indexBuffer=y3(this.gl),this.framebuffer=cM(this.gl),this.textureConfig=dp(this.gl,this.textureHalfFloatExtension)}get debug(){return W().getBool("DEBUG")}dispose(){if(this.disposed)return;this.program!=null&&console.warn("Disposing a GPGPUContext that still has a bound WebGLProgram. This is probably a resource leak, delete the program with GPGPUContext.deleteProgram before disposing."),this.outputTexture!=null&&console.warn("Disposing a GPGPUContext that still has a bound output matrix texture.  This is probably a resource leak, delete the output matrix texture with GPGPUContext.deleteMatrixTexture before disposing.");const e=this.gl;se(e,()=>e.finish()),se(e,()=>e.bindFramebuffer(e.FRAMEBUFFER,null)),se(e,()=>e.deleteFramebuffer(this.framebuffer)),se(e,()=>e.bindBuffer(e.ARRAY_BUFFER,null)),se(e,()=>e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,null)),se(e,()=>e.deleteBuffer(this.indexBuffer)),this.disposed=!0}createFloat32MatrixTexture(e,t){return this.throwIfDisposed(),w3(this.gl,e,t,this.textureConfig)}createFloat16MatrixTexture(e,t){return this.throwIfDisposed(),C3(this.gl,e,t,this.textureConfig)}createUnsignedBytesMatrixTexture(e,t){return this.throwIfDisposed(),$3(this.gl,e,t,this.textureConfig)}uploadPixelDataToTexture(e,t){this.throwIfDisposed(),N3(this.gl,e,t)}uploadDenseMatrixToTexture(e,t,s,o){this.throwIfDisposed(),S3(this.gl,e,t,s,o,this.textureConfig)}createFloat16PackedMatrixTexture(e,t){return this.throwIfDisposed(),I3(this.gl,e,t,this.textureConfig)}createPackedMatrixTexture(e,t){return this.throwIfDisposed(),v3(this.gl,e,t,this.textureConfig)}deleteMatrixTexture(e){this.throwIfDisposed(),this.outputTexture===e&&(jf(this.gl,this.framebuffer),this.outputTexture=null),se(this.gl,()=>this.gl.deleteTexture(e))}downloadByteEncodedFloatMatrixFromOutputTexture(e,t,s){return this.downloadMatrixDriver(e,()=>R3(this.gl,t,s,this.textureConfig))}downloadPackedMatrixFromBuffer(e,t,s,o,r,i){return D3(this.gl,e,t,s,o,r,i,this.textureConfig)}downloadFloat32MatrixFromBuffer(e,t){return E3(this.gl,e,t)}createBufferFromTexture(e,t,s){this.bindTextureToFrameBuffer(e);const o=T3(this.gl,t,s,this.textureConfig);return this.unbindTextureToFrameBuffer(),o}createAndWaitForFence(){const e=this.createFence(this.gl);return this.pollFence(e)}createFence(e){let t,s;if(W().getBool("WEBGL_FENCE_API_ENABLED")){const o=e,r=o.fenceSync(o.SYNC_GPU_COMMANDS_COMPLETE,0);e.flush(),s=()=>{const i=o.clientWaitSync(r,0,0);return i===o.ALREADY_SIGNALED||i===o.CONDITION_SATISFIED},t=r}else W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")>0?(t=this.beginQuery(),this.endQuery(),s=()=>this.isQueryAvailable(t,W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION"))):s=()=>!0;return{query:t,isFencePassed:s}}downloadMatrixFromPackedTexture(e,t,s){return this.downloadMatrixDriver(e,()=>A3(this.gl,t,s))}createProgram(e){this.throwIfDisposed();const t=this.gl;this.vertexShader==null&&(this.vertexShader=x3(t));const s=sM(t);se(t,()=>t.attachShader(s,this.vertexShader)),se(t,()=>t.attachShader(s,e)),oM(t,s);const o=Object.assign(s,{vao:this.createVertexArray()});return this.debug&&zc(t,o),o}buildVao(e){this.setProgram(e),this.bindVertexArray(e.vao);const t=this.gl;se(t,()=>t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,this.indexBuffer)),k3(t,e,this.vertexBuffer)}deleteProgram(e){this.throwIfDisposed(),e===this.program&&(this.program=null),e!=null&&(se(this.gl,()=>this.gl.deleteProgram(e)),this.deleteVertexArray(e.vao))}setProgram(e){this.throwIfDisposed(),this.program=e,this.program!=null&&this.debug&&zc(this.gl,this.program),se(this.gl,()=>this.gl.useProgram(e))}getUniformLocation(e,t,s=!0){return this.throwIfDisposed(),s?hM(this.gl,e,t):dM(this.gl,e,t)}getAttributeLocation(e,t){return this.throwIfDisposed(),se(this.gl,()=>this.gl.getAttribLocation(e,t))}getUniformLocationNoThrow(e,t){return this.throwIfDisposed(),this.gl.getUniformLocation(e,t)}setInputMatrixTexture(e,t,s){this.throwIfDisposed(),this.throwIfNoProgram(),pM(this.gl,e,t,s)}setOutputMatrixTexture(e,t,s){this.setOutputMatrixTextureDriver(e,s,t)}setOutputPackedMatrixTexture(e,t,s){this.throwIfDisposed();const[o,r]=Ko(t,s);this.setOutputMatrixTextureDriver(e,o,r)}setOutputMatrixWriteRegion(e,t,s,o){this.setOutputMatrixWriteRegionDriver(s,e,o,t)}setOutputPackedMatrixWriteRegion(e,t,s,o){throw new Error("setOutputPackedMatrixWriteRegion not implemented.")}debugValidate(){this.program!=null&&zc(this.gl,this.program),ia(this.gl)}executeProgram(){this.throwIfDisposed(),this.throwIfNoProgram();const e=this.gl;if(this.debug){const t=this.getVertexArray();console.assert(t===this.program.vao,"VAO changed between setProgram and executeProgram!"),this.debugValidate()}se(e,()=>e.drawElements(e.TRIANGLES,6,e.UNSIGNED_SHORT,0))}blockUntilAllProgramsCompleted(){this.throwIfDisposed(),se(this.gl,()=>this.gl.finish())}getQueryTimerExtension(){return this.disjointQueryTimerExtension==null&&(this.disjointQueryTimerExtension=ra(this.gl,W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")===2?"EXT_disjoint_timer_query_webgl2":"EXT_disjoint_timer_query")),this.disjointQueryTimerExtension}getQueryTimerExtensionWebGL2(){return this.getQueryTimerExtension()}getQueryTimerExtensionWebGL1(){return this.getQueryTimerExtension()}beginQuery(){if(W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")===2){const s=this.gl,o=this.getQueryTimerExtensionWebGL2(),r=s.createQuery();return s.beginQuery(o.TIME_ELAPSED_EXT,r),r}const e=this.getQueryTimerExtensionWebGL1(),t=e.createQueryEXT();return e.beginQueryEXT(e.TIME_ELAPSED_EXT,t),t}endQuery(){if(W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION")===2){const t=this.gl,s=this.getQueryTimerExtensionWebGL2();t.endQuery(s.TIME_ELAPSED_EXT);return}const e=this.getQueryTimerExtensionWebGL1();e.endQueryEXT(e.TIME_ELAPSED_EXT)}async waitForQueryAndGetTime(e){return await Sp(()=>this.disposed||this.isQueryAvailable(e,W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION"))),this.getQueryTime(e,W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION"))}getQueryTime(e,t){if(t===0)return null;if(t===2){const s=this.gl;return s.getQueryParameter(e,s.QUERY_RESULT)/1e6}else{const s=this.getQueryTimerExtensionWebGL1();return s.getQueryObjectEXT(e,s.QUERY_RESULT_EXT)/1e6}}isQueryAvailable(e,t){if(t===0)return!0;if(t===2){const s=this.gl,o=this.getQueryTimerExtensionWebGL2(),r=s.getQueryParameter(e,s.QUERY_RESULT_AVAILABLE);return this.disjoint==null&&(this.disjoint=this.gl.getParameter(o.GPU_DISJOINT_EXT)),r&&!this.disjoint}else{const s=this.getQueryTimerExtensionWebGL1(),o=s.getQueryObjectEXT(e,s.QUERY_RESULT_AVAILABLE_EXT);return this.disjoint==null&&(this.disjoint=this.gl.getParameter(s.GPU_DISJOINT_EXT)),o&&!this.disjoint}}pollFence(e){return new Promise(t=>{this.addItemToPoll(()=>e.isFencePassed(),()=>t())})}pollItems(){const e=F3(this.itemsToPoll.map(t=>t.isDoneFn));for(let t=0;t<=e;++t){const{resolveFn:s}=this.itemsToPoll[t];s()}this.itemsToPoll=this.itemsToPoll.slice(e+1)}addItemToPoll(e,t){if(this.itemsToPoll.push({isDoneFn:e,resolveFn:t}),this.itemsToPoll.length>1)return;let s;"setTimeoutCustom"in W().platform&&(s=W().platform.setTimeoutCustom.bind(W().platform)),Sp(()=>(this.pollItems(),this.itemsToPoll.length===0),()=>0,null,s)}bindTextureToFrameBuffer(e){this.throwIfDisposed(),Vc(this.gl,e,this.framebuffer),this.debug&&ia(this.gl)}unbindTextureToFrameBuffer(){this.outputTexture!=null?(Vc(this.gl,this.outputTexture,this.framebuffer),this.debug&&ia(this.gl)):jf(this.gl,this.framebuffer)}downloadMatrixDriver(e,t){this.bindTextureToFrameBuffer(e);const s=t();return this.unbindTextureToFrameBuffer(),s}setOutputMatrixTextureDriver(e,t,s){this.throwIfDisposed();const o=this.gl;Vc(o,e,this.framebuffer),this.debug&&ia(o),this.outputTexture=e,se(o,()=>o.viewport(0,0,t,s)),se(o,()=>o.scissor(0,0,t,s))}setOutputMatrixWriteRegionDriver(e,t,s,o){this.throwIfDisposed(),se(this.gl,()=>this.gl.scissor(e,t,s,o))}throwIfDisposed(){if(this.disposed)throw new Error("Attempted to use disposed GPGPUContext.")}throwIfNoProgram(){if(this.program==null)throw new Error("No GPU program is currently set.")}}function F3(n){let e=0;for(;e<n.length&&n[e]();++e);return e-1}const{addImpl:O3,bincountImpl:ky,bincountReduceImpl:_3,bitwiseAndImpl:L3,castImpl:M3,ceilImpl:P3,concatImpl:B3,equalImpl:z3,expImpl:V3,expm1Impl:W3,floorImpl:U3,gatherNdImpl:G3,gatherV2Impl:H3,greaterImpl:j3,greaterEqualImpl:q3,lessImpl:K3,lessEqualImpl:X3,linSpaceImpl:Y3,logImpl:Z3,maxImpl:J3,maximumImpl:Q3,minimumImpl:eP,multiplyImpl:tP,negImpl:nP,notEqualImpl:sP,prodImpl:oP,raggedGatherImpl:rP,raggedRangeImpl:iP,raggedTensorToTensorImpl:aP,rangeImpl:lP,rsqrtImpl:cP,scatterImpl:uP,sigmoidImpl:hP,simpleAbsImpl:Sy,sliceImpl:dP,sparseFillEmptyRowsImpl:pP,sparseReshapeImpl:fP,sparseSegmentReductionImpl:Ny,sqrtImpl:mP,staticRegexReplaceImpl:gP,stridedSliceImpl:xP,stringNGramsImpl:bP,stringSplitImpl:yP,stringToHashBucketFastImpl:wP,subImpl:CP,tileImpl:$P,topKImpl:vP,transposeImpl:gp,uniqueImpl:IP}=ND;function Ty(n,e){return["x","y","z","w","u","v"].slice(0,e).map(t=>`${n}.${t}`)}function Rt(n,e){return e===1?[n]:Ty(n,e)}function kP(n,e){if(n===1)return"rc";let t="";for(let s=0;s<n;s++)t+=e[s],s<n-1&&(t+=",");return t}class SP{constructor(e){if(this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0,this.outputShape=e,this.rank=e.length,this.enableShapeUniforms=Nt(this.outputShape.length),this.rank===0)this.userCode=`
        void main() {
          setOutput(vec4(getA(), 0., 0., 0.));
        }
      `;else{const t=Rt("rc",this.rank),s=_e(this.rank),o=this.getOutOfBoundsCondition(t),r=this.getSetup(t),i=this.getOutput(t);this.userCode=`
        void main() {
          ${s} rc = getOutputCoords();

          if(${o}) {
            setOutput(vec4(0));
          } else {
            ${r}

            setOutput(vec4(${i}));
          }
        }
      `}}getSourceCoordsArr(e){const t=[];for(let s=0;s<=1;s++)for(let o=0;o<=1;o++){let r=`${s===0?"r":"rp1"}, ${o===0?"c":"cp1"}`;for(let i=2;i<this.rank;i++)r=`${e[e.length-1-i]},`+r;t.push(r)}return t}getOutOfBoundsCondition(e){if(this.rank===1)return`rc > ${this.enableShapeUniforms?"outShape":this.outputShape[0]}`;let t="";for(let s=this.rank-2;s<this.rank;s++)t+=`${e[s]} >= ${this.enableShapeUniforms?`outShape[${s}]`:this.outputShape[s]}`,s<this.rank-1&&(t+="||");return t}getSetup(e){if(this.rank===1)return"";const t=e.slice(-2),s=this.enableShapeUniforms?`outShape[${this.rank} - 1]`:this.outputShape[this.rank-1],o=this.enableShapeUniforms?`outShape[${this.rank} - 2]`:this.outputShape[this.rank-2];return`
      int r = ${t[0]};
      int c = ${t[1]};
      int rp1 = r + 1;
      int cp1 = c + 1;

      bool cEdge = cp1 >= ${s};
      bool rEdge = rp1 >= ${o};
    `}getOutput(e){const t=this.getSourceCoordsArr(e);return this.rank===1?`getA(rc), (rc + 1 >= ${this.enableShapeUniforms?"outShape":this.outputShape[0]} ? 0. : getA(rc + 1)), 0, 0`:`getA(${t[0]}),
            cEdge ? 0. : getA(${t[1]}),
            rEdge ? 0. : getA(${t[2]}),
            rEdge || cEdge ? 0. : getA(${t[3]})`}}class Ey{constructor(e,t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"inputShape",type:"ivec3"}],this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length);let s="";for(let o=0;o<4;o++){let r="thisRC = rc;";o%2===1&&(r+="thisRC.z += 1;"),o>1&&(r+="thisRC.y += 1;"),s+=`
        ${r}
        ${o>0?"if(thisRC.y < rows && thisRC.z < cols){":""}
          int flatIndex = getFlatIndex(thisRC);

          ivec3 inputRC = inputCoordsFromReshapedOutCoords(flatIndex);
          vec2 inputRCInnerDims = vec2(float(inputRC.y),float(inputRC.z));

          result[${o}] =
            getChannel(getA(inputRC.x, inputRC.y, inputRC.z), inputRCInnerDims);
        ${o>0?"}":""}
      `}this.userCode=`
      ${NP(t,this.enableShapeUniforms)}
      ${this.enableShapeUniforms?fp():pp(e)}

      void main() {
        ivec3 rc = getOutputCoords();

        vec4 result = vec4(0.);

        ivec3 thisRC;
        int rows = ${this.enableShapeUniforms?"outShape[1]":e[1]};
        int cols = ${this.enableShapeUniforms?"outShape[2]":e[2]};

        ${s}

        setOutput(result);
      }
    `}}function NP(n,e){return`
    ivec3 inputCoordsFromReshapedOutCoords(int index) {
      ${e?kM(["r","c","d"],"inputShape"):mo(["r","c","d"],n)}
      return ivec3(r, c, d);
    }
  `}class TP{constructor(e){this.gpgpu=e,this.numUsedTextures=0,this.numFreeTextures=0,this._numBytesAllocated=0,this._numBytesFree=0,this.freeTextures={},this.usedTextures={},this.logEnabled=!1}acquireTexture(e,t,s){const o=Zf(t,s),r=Jf(e,o,s);r in this.freeTextures||(this.freeTextures[r]=[]),r in this.usedTextures||(this.usedTextures[r]=[]);const i=Yf(e,o,this.gpgpu.gl,this.gpgpu.textureConfig,s);if(this.freeTextures[r].length>0){this.numFreeTextures--,this.numUsedTextures++,this._numBytesFree-=i,this.log();const l=this.freeTextures[r].pop();return this.usedTextures[r].push(l),l}let a;return o===xt.PACKED_2X2_FLOAT32?a=this.gpgpu.createPackedMatrixTexture(e[0],e[1]):o===xt.PACKED_2X2_FLOAT16?a=this.gpgpu.createFloat16PackedMatrixTexture(e[0],e[1]):o===xt.UNPACKED_FLOAT32?a=this.gpgpu.createFloat32MatrixTexture(e[0],e[1]):o===xt.UNPACKED_FLOAT16?a=this.gpgpu.createFloat16MatrixTexture(e[0],e[1]):o===xt.PACKED_4X1_UNSIGNED_BYTE&&(a=this.gpgpu.createUnsignedBytesMatrixTexture(e[0],e[1])),this.usedTextures[r].push(a),this.numUsedTextures++,this._numBytesAllocated+=i,this.log(),a}releaseTexture(e,t,s,o){if(this.freeTextures==null)return;const r=Zf(s,o),i=Jf(t,r,o);i in this.freeTextures||(this.freeTextures[i]=[]);const a=Yf(t,r,this.gpgpu.gl,this.gpgpu.textureConfig,o),l=W().getNumber("WEBGL_DELETE_TEXTURE_THRESHOLD");l!==-1&&this._numBytesAllocated>l?(this.gpgpu.deleteMatrixTexture(e.texture),this._numBytesAllocated-=a):(this.freeTextures[i].push(e),this.numFreeTextures++,this._numBytesFree+=a),this.numUsedTextures--;const c=this.usedTextures[i],u=c&&c.indexOf(e);if(u==null||u<0)throw new Error("Cannot release a texture that was never provided by this texture manager");c[u]=c[c.length-1],c.pop(),this.log()}log(){if(!this.logEnabled)return;const e=this.numFreeTextures+this.numUsedTextures;console.log("Free/Used",`${this.numFreeTextures} / ${this.numUsedTextures}`,`(${e})`);const t=this._numBytesFree/this._numBytesAllocated;console.log(`Bytes allocated: ${this._numBytesAllocated}`),console.log(`Bytes unused: ${this._numBytesFree} (${Math.round(100*t)}%)`)}get numBytesAllocated(){return this._numBytesAllocated}get numBytesFree(){return this._numBytesFree}getNumUsedTextures(){return this.numUsedTextures}getNumFreeTextures(){return this.numFreeTextures}dispose(){if(this.freeTextures!=null){for(const e in this.freeTextures)this.freeTextures[e].forEach(t=>{this.gpgpu.deleteMatrixTexture(t.texture)});for(const e in this.usedTextures)this.usedTextures[e].forEach(t=>{this.gpgpu.deleteMatrixTexture(t.texture)});this.freeTextures=null,this.usedTextures=null,this.numUsedTextures=0,this.numFreeTextures=0,this._numBytesAllocated=0,this._numBytesFree=0}}}function EP(n,e){const t=n;if(e===t.R32F)return 4;if(e===t.R16F)return 2;if(e===t.RGBA32F)return 16;if(e===n.RGBA)return 16;if(e===t.RGBA16F)return 8;if(e===t.RGBA8)return 4;throw new Error(`Unknown internal format ${e}`)}function Yf(n,e,t,s,o){const r=RP(e,s);let i;if(o){const[l,c]=Ko(n[0],n[1]);i=l*c}else{const[l,c]=ji(n[0],n[1]);i=l*c}const a=EP(t,r);return i*a}function RP(n,e){switch(n){case xt.PACKED_2X2_FLOAT32:return vy(e);case xt.PACKED_2X2_FLOAT16:return Iy(e);case xt.UNPACKED_FLOAT32:return wy(e);case xt.UNPACKED_FLOAT16:return Cy(e);case xt.PACKED_4X1_UNSIGNED_BYTE:return $y(e);default:throw new Error(`Unknown physical texture type ${n}`)}}function DP(n){return W().getBool("WEBGL_RENDER_FLOAT32_ENABLED")?n?xt.PACKED_2X2_FLOAT32:xt.UNPACKED_FLOAT32:n?xt.PACKED_2X2_FLOAT16:xt.UNPACKED_FLOAT16}function Zf(n,e){if(n===Xt.UPLOAD)return xt.PACKED_2X2_FLOAT32;if(n===Xt.RENDER||n==null)return DP(e);if(n===Xt.DOWNLOAD||n===Xt.PIXELS)return xt.PACKED_4X1_UNSIGNED_BYTE;throw new Error(`Unknown logical texture type ${n}`)}function Jf(n,e,t){return`${n[0]}_${n[1]}_${e}_${t}`}class Dn{constructor(e,t){this.variableNames=["A"],this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length),this.userCode=`
      float unaryOperation(float x) {
        ${t}
      }

      void main() {
        float x = getAAtOutCoords();
        float y = unaryOperation(x);

        setOutput(y);
      }
    `}}const hn="if (isnan(x)) return x;",AP="return x;",Qf="return abs(x);",FP="return (x >= 0.0) ? x : (exp(x) - 1.0);",OP=hn+`
  return (x < 0.0) ? 0.0 : x;
`,_P=hn+`
  return (x < 0.0) ? 0.0 : min(6.0, x);
`,ls="return x;",LP="return 1.0 / (1.0 + exp(-1.0 * x));";const MP="return x;",PP=`
  vec4 result;

  result.r = (x.r >= 0.0) ? x.r : (exp(x.r) - 1.0);
  result.g = (x.g >= 0.0) ? x.g : (exp(x.g) - 1.0);
  result.b = (x.b >= 0.0) ? x.b : (exp(x.b) - 1.0);
  result.a = (x.a >= 0.0) ? x.a : (exp(x.a) - 1.0);

  return result;
`,BP=`
  vec4 result = x * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,zP=`
  vec4 result = min(x, vec4(6.)) * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,VP="return 1.0 / (1.0 + exp(-1.0 * x));";class hs{constructor(e,t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length),this.userCode=`
      vec4 unaryOperation(vec4 x) {
        ${t}
      }

      void main() {
        vec4 x = getAAtOutCoords();
        vec4 y = unaryOperation(x);

        setOutput(y);
      }
    `}}class WP{constructor(e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!1,this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length);const t=e.length,s=Rt("rc",t),o=_e(t),r=kP(t,s),i=s.slice(-2),a=t<=1?"rc":`vec2(${i.join(",")})`;this.userCode=`
      void main() {
        ${o} rc = getOutputCoords();
        vec4 packedInput = getA(${r});

        setOutput(getChannel(packedInput, ${a}));
      }
    `}}const UP=nx,GP=1e-7,HP=1e-4,ca={};function jP(n){return n in ca||(ca[n]={}),ca[n]}const qP=W().getNumber("CPU_HANDOFF_SIZE_THRESHOLD"),KP=600;function XP(){return W().global.screen==null?1024:W().global.screen.height*W().global.screen.width*window.devicePixelRatio*KP/1024/1024}class Cc extends Ou{nextDataId(){return Cc.nextDataId++}constructor(e){if(super(),this.pendingRead=new WeakMap,this.pendingDisposal=new WeakSet,this.dataRefCount=new WeakMap,this.numBytesInGPU=0,this.uploadWaitMs=0,this.downloadWaitMs=0,this.lastGlFlushTime=0,this.warnedAboutMemory=!1,this.pendingDeletes=0,this.disposed=!1,!W().getBool("HAS_WEBGL"))throw new Error("WebGL is not supported on this device");let t;if(e!=null){if(e instanceof Gc)t=e;else{const s=vn(W().getNumber("WEBGL_VERSION"),e);t=new Gc(s)}this.binaryCache={},this.gpgpuCreatedLocally=!1}else{const s=vn(W().getNumber("WEBGL_VERSION"));t=new Gc(s),this.binaryCache=jP(W().getNumber("WEBGL_VERSION")),this.gpgpuCreatedLocally=!0}this.gpgpu=t,this.canvas=this.gpgpu.gl.canvas,this.textureManager=new TP(this.gpgpu),this.numMBBeforeWarning=XP(),this.texData=new Tm(this,kn())}numDataIds(){return this.texData.numDataIds()-this.pendingDeletes}writeTexture(e,t,s,o,r,i){const a=this.makeTensorInfo(t,s),l=this.texData.get(a.dataId);l.isPacked=!1,l.texture={texture:e,texShape:[o,r]},l.texShape=[o,r];const c=aa(t),u=new Xf(c,!1,i),h=this.runWebGLProgram(u,[a],s,[[o,r]]);return h.shape=t,l.texture=null,this.disposeIntermediateTensorInfo(a),h.dataId}write(e,t,s){if((W().getBool("WEBGL_CHECK_NUMERICAL_PROBLEMS")||W().getBool("DEBUG"))&&this.checkNumericalProblems(e),s==="complex64"&&e!=null)throw new Error("Cannot write to a complex64 dtype. Please use tf.complex(real, imag).");const o={id:this.nextDataId()};return this.texData.set(o,{shape:t,dtype:s,values:e,usage:Xt.UPLOAD,refCount:1}),o}refCount(e){return this.texData.has(e)?this.texData.get(e).refCount:0}incRef(e){const t=this.texData.get(e);t.refCount++}decRef(e){if(this.texData.has(e)){const t=this.texData.get(e);t.refCount--}}move(e,t,s,o,r){if(W().getBool("DEBUG")&&this.checkNumericalProblems(t),o==="complex64")throw new Error("Cannot write to a complex64 dtype. Please use tf.complex(real, imag).");this.texData.set(e,{shape:s,dtype:o,values:t,usage:Xt.UPLOAD,refCount:r})}disposeIntermediateTensorInfo(e){this.disposeData(e.dataId)}readSync(e){const t=this.texData.get(e),{values:s,dtype:o,complexTensorInfos:r,slice:i,shape:a,isPacked:l}=t;if(i!=null){let d;l?d=new hs(a,ls):d=new Dn(a,ls);const p=this.runWebGLProgram(d,[{dataId:e,shape:a,dtype:o}],o),f=this.readSync(p.dataId);return this.disposeIntermediateTensorInfo(p),f}if(s!=null)return this.convertAndCacheOnCPU(e);if(o==="string")return s;const c=this.activeTimers!=null;let u;c&&(u=Ot());let h;if(o==="complex64"){const d=this.readSync(r.real.dataId),p=this.readSync(r.imag.dataId);h=Zn(d,p)}else h=this.getValuesFromTexture(e);return c&&(this.downloadWaitMs+=Ot()-u),this.convertAndCacheOnCPU(e,h)}async read(e){if(this.pendingRead.has(e)){const f=this.pendingRead.get(e);return new Promise(m=>f.push(m))}const t=this.texData.get(e),{values:s,shape:o,slice:r,dtype:i,complexTensorInfos:a,isPacked:l}=t;if(r!=null){let f;l?f=new hs(o,ls):f=new Dn(o,ls);const m=this.runWebGLProgram(f,[{dataId:e,shape:o,dtype:i}],i),g=this.read(m.dataId);return this.disposeIntermediateTensorInfo(m),g}if(s!=null)return this.convertAndCacheOnCPU(e);if(W().getBool("DEBUG")&&!W().getBool("WEBGL_DOWNLOAD_FLOAT_ENABLED")&&W().getNumber("WEBGL_VERSION")===2)throw new Error("tensor.data() with WEBGL_DOWNLOAD_FLOAT_ENABLED=false and WEBGL_VERSION=2 not yet supported.");let c=null,u;if(i!=="complex64"&&W().get("WEBGL_BUFFER_SUPPORTED")){u=this.decode(e);const f=this.texData.get(u.dataId);c=this.gpgpu.createBufferFromTexture(f.texture.texture,...oa(o))}this.pendingRead.set(e,[]),i!=="complex64"&&await this.gpgpu.createAndWaitForFence();let h;if(i==="complex64"){const f=await Promise.all([this.read(a.real.dataId),this.read(a.imag.dataId)]),m=f[0],g=f[1];h=Zn(m,g)}else if(c==null)h=this.getValuesFromTexture(e);else{const f=q(o);h=this.gpgpu.downloadFloat32MatrixFromBuffer(c,f)}if(u!=null&&this.disposeIntermediateTensorInfo(u),c!=null){const f=this.gpgpu.gl;se(f,()=>f.deleteBuffer(c))}const d=this.convertAndCacheOnCPU(e,h),p=this.pendingRead.get(e);return this.pendingRead.delete(e),p.forEach(f=>f(d)),this.pendingDisposal.has(e)&&(this.pendingDisposal.delete(e),this.disposeData(e)&&kn().removeDataId(e,this),this.pendingDeletes--),d}readToGPU(e,t={}){const s=this.texData.get(e),{values:o,shape:r,slice:i,dtype:a,isPacked:l,texture:c}=s;if(a==="complex64")throw new Error("Does not support reading texture for complex64 dtype.");if(i!=null){let p;l?p=new hs(r,ls):p=new Dn(r,ls);const f=this.runWebGLProgram(p,[{dataId:e,shape:r,dtype:a}],a),m=this.readToGPU(f,t);return this.disposeIntermediateTensorInfo(f),m}if(c==null)throw o!=null?new Error("Data is not on GPU but on CPU."):new Error("There is no data on GPU or CPU.");const u=this.decode(e,t.customTexShape),h=kn().makeTensorFromTensorInfo(u),d=this.texData.get(u.dataId);return Object.assign({tensorRef:h},d.texture)}bufferSync(e){const t=this.readSync(e.dataId);if(e.dtype==="string")try{const s=t.map(o=>gs(o));return we(e.shape,e.dtype,s)}catch{throw new Error("Failed to decode encoded string bytes into utf-8")}return we(e.shape,e.dtype,t)}checkNumericalProblems(e){if(e!=null)for(let t=0;t<e.length;t++){const s=e[t];if(!JL(s))throw W().getBool("WEBGL_RENDER_FLOAT32_CAPABLE")?Error(`The value ${s} cannot be represented with your current settings. Consider enabling float32 rendering: 'tf.env().set('WEBGL_RENDER_FLOAT32_ENABLED', true);'`):Error(`The value ${s} cannot be represented on this device.`)}}getValuesFromTexture(e){const{shape:t,dtype:s,isPacked:o}=this.texData.get(e),r=q(t);if(W().getBool("WEBGL_DOWNLOAD_FLOAT_ENABLED")){const d=this.decode(e),p=this.texData.get(d.dataId),f=this.gpgpu.downloadMatrixFromPackedTexture(p.texture.texture,...oa(t)).subarray(0,r);return this.disposeIntermediateTensorInfo(d),f}const i=W().getBool("WEBGL_PACK")&&o===!0,a=i?aa(t):t,l=i?new f3(a):new p3(a),c=this.runWebGLProgram(l,[{shape:a,dtype:s,dataId:e}],"float32"),u=this.texData.get(c.dataId),h=this.gpgpu.downloadByteEncodedFloatMatrixFromOutputTexture(u.texture.texture,u.texShape[0],u.texShape[1]).subarray(0,r);return this.disposeIntermediateTensorInfo(c),h}timerAvailable(){return W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0}time(e){const t=this.activeTimers,s=[];let o=!1;this.programTimersStack==null?(this.programTimersStack=s,o=!0):this.activeTimers.push(s),this.activeTimers=s,e();const r=Ks(this.activeTimers.map(l=>l.query)).filter(l=>l!=null),i=Ks(this.activeTimers.map(l=>l.name)).filter(l=>l!=null);this.activeTimers=t,o&&(this.programTimersStack=null);const a={uploadWaitMs:this.uploadWaitMs,downloadWaitMs:this.downloadWaitMs,kernelMs:null,wallMs:null};return(async()=>{if(W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0){const l=await Promise.all(r);a.kernelMs=Nw(l),a.getExtraProfileInfo=()=>l.map((c,u)=>({name:i[u],ms:c})).map(c=>`${c.name}: ${c.ms}`).join(", ")}else a.kernelMs={error:"WebGL query timers are not supported in this environment."};return this.uploadWaitMs=0,this.downloadWaitMs=0,a})()}memory(){return{unreliable:!1,numBytesInGPU:this.numBytesInGPU,numBytesInGPUAllocated:this.textureManager.numBytesAllocated,numBytesInGPUFree:this.textureManager.numBytesFree}}startTimer(){return W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0?this.gpgpu.beginQuery():{startMs:Ot(),endMs:null}}endTimer(e){return W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0?(this.gpgpu.endQuery(),e):(e.endMs=Ot(),e)}async getQueryTime(e){if(W().getNumber("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_RELIABLE")>0)return this.gpgpu.waitForQueryAndGetTime(e);const t=e;return t.endMs-t.startMs}disposeData(e,t=!1){if(this.pendingDisposal.has(e))return!1;if(!this.texData.has(e))return!0;if(t?this.texData.get(e).refCount=0:this.texData.get(e).refCount--,!t&&this.texData.get(e).refCount>0)return!1;if(this.pendingRead.has(e))return this.pendingDisposal.add(e),this.pendingDeletes++,!1;this.releaseGPUData(e);const{complexTensorInfos:s}=this.texData.get(e);return s!=null&&(this.disposeData(s.real.dataId,t),this.disposeData(s.imag.dataId,t)),this.texData.delete(e),!0}releaseGPUData(e){const{texture:t,dtype:s,texShape:o,usage:r,isPacked:i,slice:a}=this.texData.get(e),l=a&&a.origDataId||e,c=this.dataRefCount.get(l);c>1?this.dataRefCount.set(l,c-1):(this.dataRefCount.delete(l),t!=null&&(this.numBytesInGPU-=this.computeBytes(o,s),this.textureManager.releaseTexture(t,o,r,i)));const u=this.texData.get(e);u.texture=null,u.texShape=null,u.isPacked=!1,u.slice=null}getTexture(e){return this.uploadToGPU(e),this.texData.get(e).texture.texture}getDataInfo(e){return this.texData.get(e)}shouldExecuteOnCPU(e,t=qP){return W().getBool("WEBGL_CPU_FORWARD")&&e.every(s=>this.texData.get(s.dataId).texture==null&&q(s.shape)<t)}getGPGPUContext(){return this.gpgpu}where(e){Kt("tf.where() in webgl locks the UI thread. Call tf.whereAsync() instead");const t=e.dataSync();return UP(e.shape,t)}packedUnaryOp(e,t,s){const o=new hs(e.shape,t),r=this.compileAndRun(o,[e],s);return kn().makeTensorFromTensorInfo(r)}abs(e){if(this.shouldExecuteOnCPU([e])&&e.dtype!=="complex64"){const o=Sy(this.texData.get(e.dataId).values);return this.makeOutput(e.shape,e.dtype,o)}if(W().getBool("WEBGL_PACK_UNARY_OPERATIONS"))return this.packedUnaryOp(e,Qf,e.dtype);const t=new Dn(e.shape,Qf),s=this.compileAndRun(t,[e]);return kn().makeTensorFromTensorInfo(s)}makeTensorInfo(e,t,s){let o;if(t==="string"&&s!=null&&s.length>0&&Rr(s[0])){const r=s.map(i=>ps(i));o=this.write(r,e,t)}else o=this.write(s,e,t);return this.texData.get(o).usage=null,{dataId:o,shape:e,dtype:t}}makeOutput(e,t,s){return kn().makeTensorFromTensorInfo(this.makeTensorInfo(e,t,s),this)}unpackTensor(e){const t=new WP(e.shape);return this.runWebGLProgram(t,[e],e.dtype)}packTensor(e){const t=new SP(e.shape);return this.runWebGLProgram(t,[e],e.dtype,null,!0)}packedReshape(e,t){const s=[Po(e.shape),...Bo(e.shape)],o={dtype:e.dtype,shape:s,dataId:e.dataId},r=[Po(t),...Bo(t)],i=new Ey(r,s),a=!0,l=[s],c=this.runWebGLProgram(i,[o],e.dtype,l,a);return{dataId:c.dataId,shape:t,dtype:c.dtype}}decode(e,t){const s=this.texData.get(e),{isPacked:o,shape:r,dtype:i}=s;if(t!=null){const d=q(r),p=t[0]*t[1]*4;k(d<=p,()=>"customTexShape is too small. Row * Column * 4 should be equal or larger than the size of the tensor data.")}const a=aa(r);let l;o?l=new d3(a):l=new h3(a);const c=!0,u=[t??oa(a)],h=this.runWebGLProgram(l,[{shape:a,dtype:i,dataId:e}],i,u,c,t);return{dtype:i,shape:r,dataId:h.dataId}}runWebGLProgram(e,t,s,o,r=!1,i){const a=this.makeTensorInfo(e.outputShape,s),l=this.texData.get(a.dataId);if(e.packedOutput&&(l.isPacked=!0),e.outPackingScheme===Sr.DENSE){const x=i??oa(e.outputShape);l.texShape=x.map(b=>b*2)}if(e.outTexUsage!=null&&(l.usage=e.outTexUsage),q(a.shape)===0)return l.values=$t(a.dtype,0),a;const c=[],u=t.map(x=>{if(x.dtype==="complex64")throw new Error("GPGPUProgram does not support complex64 input. For complex64 dtypes, please separate the program into real and imaginary parts.");let b=this.texData.get(x.dataId);if(b.texture==null){if(!e.packedInputs&&q(x.shape)<=W().getNumber("WEBGL_SIZE_UPLOAD_UNIFORM"))return{shape:x.shape,texData:null,isUniform:!0,uniformValues:b.values};e.packedInputs&&(b.isPacked=!0,b.shape=x.shape)}if(this.uploadToGPU(x.dataId),!!b.isPacked!=!!e.packedInputs)x=b.isPacked?this.unpackTensor(x):this.packTensor(x),c.push(x),b=this.texData.get(x.dataId);else if(b.isPacked&&!Ka(b.shape,x.shape)){const w=x,y=x.shape;x.shape=b.shape,x=this.packedReshape(x,y),c.push(x),b=this.texData.get(x.dataId),w.shape=y}return{shape:x.shape,texData:b,isUniform:!1}});this.uploadToGPU(a.dataId);const h={shape:a.shape,texData:l,isUniform:!1},d=u3(e,u,h),p=this.getAndSaveBinary(d,()=>l3(this.gpgpu,e,u,h)),f=this.activeTimers!=null;let m;f&&(m=this.startTimer()),W().get("ENGINE_COMPILE_ONLY")||c3(this.gpgpu,p,u,h,o),c.forEach(x=>this.disposeIntermediateTensorInfo(x)),f&&(m=this.endTimer(m),this.activeTimers.push({name:e.constructor.name,query:this.getQueryTime(m)}));const g=W().getNumber("WEBGL_FLUSH_THRESHOLD");if(g>0){const x=Ot();x-this.lastGlFlushTime>g&&(this.gpgpu.gl.flush(),this.lastGlFlushTime=x)}if(!W().getBool("WEBGL_LAZILY_UNPACK")&&l.isPacked&&r===!1){const x=this.unpackTensor(a);return this.disposeIntermediateTensorInfo(a),x}return a}compileAndRun(e,t,s,o,r=!1){return s=s||t[0].dtype,this.runWebGLProgram(e,t,s,o,r)}getAndSaveBinary(e,t){return e in this.binaryCache||(this.binaryCache[e]=t()),this.binaryCache[e]}getTextureManager(){return this.textureManager}dispose(){this.disposed||(W().getBool("IS_TEST")||Object.keys(this.binaryCache).forEach(t=>{this.gpgpu.deleteProgram(this.binaryCache[t].webGLProgram),delete this.binaryCache[t]}),this.textureManager.dispose(),this.canvas!=null&&typeof HTMLCanvasElement<"u"&&this.canvas instanceof HTMLCanvasElement?this.canvas.remove():this.canvas=null,this.gpgpuCreatedLocally&&(this.gpgpu.program=null,this.gpgpu.dispose()),this.disposed=!0)}floatPrecision(){return this.floatPrecisionValue==null&&(this.floatPrecisionValue=V(()=>{if(!W().get("WEBGL_RENDER_FLOAT32_ENABLED")){const e=W().getBool("DEBUG");W().set("DEBUG",!1);const t=this.abs(Ee(1e-8)).dataSync()[0];if(W().set("DEBUG",e),t>0)return 32}return 16})),this.floatPrecisionValue}epsilon(){return this.floatPrecision()===32?GP:HP}uploadToGPU(e){const t=this.texData.get(e),{shape:s,dtype:o,values:r,texture:i,usage:a,isPacked:l}=t;if(i!=null)return;const c=this.activeTimers!=null;let u;c&&(u=Ot());let h=t.texShape;if(h==null&&(h=gM(s,l),t.texShape=h),r!=null){const d=aa(s);let p,f=h[1],m=h[0];const g=r instanceof Uint8Array||r instanceof Uint8ClampedArray;(l||!g)&&([f,m]=Ko(h[0],h[1])),l?p=new g3(d,g):p=new Xf(d,g);const x=g?[m,f]:h,b=this.makeTensorInfo(x,o),w=this.texData.get(b.dataId);g?w.usage=Xt.PIXELS:w.usage=Xt.UPLOAD,w.texShape=x,this.gpgpu.uploadDenseMatrixToTexture(this.getTexture(b.dataId),f,m,r);const y=[[m,f]],v=this.runWebGLProgram(p,[b],o,y,!0),N=this.texData.get(v.dataId);t.texShape=N.texShape,t.isPacked=N.isPacked,t.usage=N.usage,W().get("ENGINE_COMPILE_ONLY")?this.disposeData(v.dataId):(t.texture=N.texture,t.values=null,this.texData.delete(v.dataId)),this.disposeIntermediateTensorInfo(b),c&&(this.uploadWaitMs+=Ot()-u)}else{const d=this.acquireTexture(h,a,o,l);t.texture=d}}convertAndCacheOnCPU(e,t){const s=this.texData.get(e),{dtype:o}=s;return t!=null&&(s.values=YP(t,o)),s.values}acquireTexture(e,t,s,o){if(this.numBytesInGPU+=this.computeBytes(e,s),!this.warnedAboutMemory&&this.numBytesInGPU>this.numMBBeforeWarning*1024*1024){const r=(this.numBytesInGPU/1024/1024).toFixed(2);this.warnedAboutMemory=!0,console.warn(`High memory usage in GPU: ${r} MB, most likely due to a memory leak`)}return this.textureManager.acquireTexture(e,t,o)}computeBytes(e,t){return e[0]*e[1]*va(t)}checkCompileCompletion(){for(const[,e]of Object.entries(this.binaryCache))this.checkCompletion_(e)}async checkCompileCompletionAsync(){const e=[];if(this.gpgpu.parallelCompilationExtension){for(const[,t]of Object.entries(this.binaryCache))e.push(this.checkCompletionAsync_(t));return Promise.all(e)}else{for(const[,t]of Object.entries(this.binaryCache)){const s=new Promise(o=>{try{this.checkCompletion_(t),o(!0)}catch(r){throw r}});e.push(s)}return Promise.all(e)}}async checkCompletionAsync_(e){return this.gpgpu.gl.getProgramParameter(e.webGLProgram,this.gpgpu.parallelCompilationExtension.COMPLETION_STATUS_KHR)?this.checkCompletion_(e):(await xx(),this.checkCompletionAsync_(e))}checkCompletion_(e){if(this.gpgpu.gl.getProgramParameter(e.webGLProgram,this.gpgpu.gl.LINK_STATUS)===!1)throw console.log(this.gpgpu.gl.getProgramInfoLog(e.webGLProgram)),this.gpgpu.gl.getShaderParameter(e.fragmentShader,this.gpgpu.gl.COMPILE_STATUS)===!1?(fy(e.source,this.gpgpu.gl.getShaderInfoLog(e.fragmentShader)),new Error("Failed to compile fragment shader.")):new Error("Failed to link vertex and fragment shaders.");return!0}getUniformLocations(){for(const e of Object.values(this.binaryCache)){this.gpgpu.buildVao(e.webGLProgram);const{variablesLocations:t,customUniformLocations:s,infLoc:o,nanLoc:r,outShapeLocation:i,outShapeStridesLocation:a,outTexShapeLocation:l}=yy(this.gpgpu,e.program,e.webGLProgram);e.variablesLocations=t,e.customUniformLocations=s,e.infLoc=o,e.nanLoc=r,e.outShapeLocation=i,e.outShapeStridesLocation=a,e.outTexShapeLocation=l}}createTensorFromGPUData(e,t,s){e.channels=e.channels||"RGBA";const{texture:o,height:r,width:i,channels:a}=e,l=kn().backend;if(!l.gpgpu.gl.isTexture(o))throw new Error("The texture is invalid. Also, please make sure the texture and the TFJS WebGL backend are using the same canvas. If you want to use your own custom canvas, you have to create and use the custom TFJS WebGL backend created from the canvas through 'new tf.MathBackendWebGL(customCanvas)'.");const c=l.writeTexture(o,t,s,r,i,a);return kn().makeTensorFromDataId(c,t,s,l)}}Cc.nextDataId=0;function YP(n,e){if(e==="float32"||e==="complex64")return n;if(e==="int32"||e==="bool"){const t=e==="int32"?new Int32Array(n.length):new Uint8Array(n.length);for(let s=0;s<t.length;++s)t[s]=Math.round(n[s]);return t}else throw new Error(`Unknown dtype ${e}`)}gg()&&wg("webgl",()=>new Cc,2);const xp=`
  if (isnan(a)) return a;
  if (isnan(b)) return b;
`;class ao{constructor(e,t,s){this.variableNames=["A","B"],this.outputShape=ge(t,s),this.enableShapeUniforms=Nt(this.outputShape.length),this.userCode=`
      float binaryOperation(float a, float b) {
        ${e}
      }

      void main() {
        float a = getAAtOutCoords();
        float b = getBAtOutCoords();
        setOutput(binaryOperation(a, b));
      }
    `}}const xo=`
  result.r = isNaN.r ? NAN : result.r;
  result.g = isNaN.g ? NAN : result.g;
  result.b = isNaN.b ? NAN : result.b;
  result.a = isNaN.a ? NAN : result.a;
`;class Qo{constructor(e,t,s,o=!1){this.variableNames=["A","B"],this.supportsBroadcasting=!0,this.packedInputs=!0,this.packedOutput=!0,this.outputShape=ge(t,s);const r=this.outputShape.length;this.enableShapeUniforms=Nt(r);let i="";if(o)if(r===0||q(this.outputShape)===1)i=`
          result.y = 0.;
          result.z = 0.;
          result.w = 0.;
        `;else if(i=`
          ${_e(r)} coords = getOutputCoords();
        `,r===1)this.enableShapeUniforms?i+=`
            result.y = (coords + 1) >= outShape ? 0. : result.y;
            result.z = 0.;
            result.w = 0.;
          `:i+=`
            result.y = (coords + 1) >= ${this.outputShape[0]} ? 0. : result.y;
            result.z = 0.;
            result.w = 0.;
          `;else{const l=Rt("coords",r);this.enableShapeUniforms?i+=`
            bool nextRowOutOfBounds =
              (${l[r-2]} + 1) >= outShape[${r} - 2];
            bool nextColOutOfBounds =
              (${l[r-1]} + 1) >= outShape[${r} - 1];
            result.y = nextColOutOfBounds ? 0. : result.y;
            result.z = nextRowOutOfBounds ? 0. : result.z;
            result.w = nextColOutOfBounds || nextRowOutOfBounds ? 0. : result.w;
          `:i+=`
            bool nextRowOutOfBounds =
              (${l[r-2]} + 1) >= ${this.outputShape[r-2]};
            bool nextColOutOfBounds =
              (${l[r-1]} + 1) >= ${this.outputShape[r-1]};
            result.y = nextColOutOfBounds ? 0. : result.y;
            result.z = nextRowOutOfBounds ? 0. : result.z;
            result.w = nextColOutOfBounds || nextRowOutOfBounds ? 0. : result.w;
          `}this.userCode=`
      vec4 binaryOperation(vec4 a, vec4 b) {
        ${e}
      }

      void main() {
        vec4 a = getAAtOutCoords();
        vec4 b = getBAtOutCoords();

        vec4 result = binaryOperation(a, b);
        ${i}

        setOutput(result);
      }
    `}}function jt(n){const{inputs:e,backend:t}=n,{x:s}=e;return t.incRef(s.dataId),{dataId:s.dataId,shape:s.shape,dtype:s.dtype}}const ZP={kernelName:Zr,backendName:"webgl",kernelFunc:jt};function As(n){const{inputs:e,backend:t}=n,{real:s,imag:o}=e,r=t.makeTensorInfo(s.shape,"complex64"),i=t.texData.get(r.dataId),a=jt({inputs:{x:s},backend:t}),l=jt({inputs:{x:o},backend:t});return i.complexTensorInfos={real:a,imag:l},r}const JP={kernelName:Xu,backendName:"webgl",kernelFunc:As};const Ry="return (a < 0.) ? b * a : a;",Dy=`
  vec4 aLessThanZero = vec4(lessThan(a, vec4(0.)));
  return (aLessThanZero * (b * a)) + ((vec4(1.0) - aLessThanZero) * a);
`;function QP(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{alpha:r}=s,i=t.makeTensorInfo([],"float32",vs(r,"float32")),a=W().getBool("WEBGL_PACK_BINARY_OPERATIONS")?new Qo(Dy,o.shape,i.shape):new ao(Ry,o.shape,i.shape),l=t.runWebGLProgram(a,[o,i],"float32");return t.disposeIntermediateTensorInfo(i),l}const eB={kernelName:bl,backendName:"webgl",kernelFunc:QP};const Ay="return (a < 0.) ? b * a : a;",Fy=`
  vec4 aLessThanZero = vec4(lessThan(a, vec4(0.)));
  return (aLessThanZero * (b * a)) + ((vec4(1.0) - aLessThanZero) * a);
`;function tB(n){const{inputs:e,backend:t}=n,{x:s,alpha:o}=e,r=W().getBool("WEBGL_PACK_BINARY_OPERATIONS")?new Qo(Fy,s.shape,o.shape):new ao(Ay,s.shape,o.shape);return t.runWebGLProgram(r,[s,o],"float32")}const nB={kernelName:Ml,backendName:"webgl",kernelFunc:tB};const er="if (isnan(x)) return x;";function Se({opSnippet:n,packedOpSnippet:e,cpuKernelImpl:t,dtype:s}){return({inputs:o,backend:r})=>{const{x:i}=o,a=r,l=s||i.dtype;if(a.shouldExecuteOnCPU([i])&&t!=null){const h=a.texData.get(i.dataId),d=t(h.values,l);return a.makeTensorInfo(i.shape,l,d)}const c=W().getBool("WEBGL_PACK_UNARY_OPERATIONS")&&e!=null;let u;return c?u=new hs(i.shape,e):u=new Dn(i.shape,n),a.runWebGLProgram(u,[i],l)}}function Ct({opSnippet:n,packedOpSnippet:e,checkOutOfBounds:t=!1,supportsComplex:s=!1,cpuKernelImpl:o,dtype:r}){return({inputs:i,backend:a})=>{const{a:l,b:c}=i,u=a;if(s&&l.dtype==="complex64"){const f=u.texData.get(l.dataId),m=u.texData.get(c.dataId),[g,x]=[[f.complexTensorInfos.real,m.complexTensorInfos.real],[f.complexTensorInfos.imag,m.complexTensorInfos.imag]].map(w=>{const[y,C]=w,v={dataId:y.dataId,dtype:y.dtype,shape:l.shape},N={dataId:C.dataId,dtype:C.dtype,shape:c.shape},T=new ao(n,l.shape,c.shape);return u.runWebGLProgram(T,[v,N],Gt(y.dtype,C.dtype))}),b=As({inputs:{real:g,imag:x},backend:u});return u.disposeIntermediateTensorInfo(g),u.disposeIntermediateTensorInfo(x),b}const h=r||Gt(l.dtype,c.dtype);if((l.dtype==="string"||c.dtype==="string"||u.shouldExecuteOnCPU([l,c]))&&o!=null){const f=u.texData.get(l.dataId).values,m=u.texData.get(c.dataId).values,g=l.dtype==="string"?Jn(f):f,x=l.dtype==="string"?Jn(m):m,[b,w]=o(l.shape,c.shape,g,x,h),y=u.makeTensorInfo(w,h),C=u.texData.get(y.dataId);return C.values=b,y}const d=W().getBool("WEBGL_PACK_BINARY_OPERATIONS")&&e!=null;let p;return d?p=new Qo(e,l.shape,c.shape,t):p=new ao(n,l.shape,c.shape),u.runWebGLProgram(p,[l,c],h)}}function Nr(n,e=!1){if(n==="linear")return e?MP:AP;if(n==="relu")return e?BP:OP;if(n==="elu")return e?PP:FP;if(n==="relu6")return e?zP:_P;if(n==="prelu")return e?Fy:Ay;if(n==="leakyrelu")return e?Dy:Ry;if(n==="sigmoid")return e?VP:LP;throw new Error(`Activation ${n} has not been implemented for the WebGL backend.`)}class Oy{constructor(e,t,s,o=!1,r=!1,i=!1,a=null,l=!1,c=!1){this.variableNames=["matrixA","matrixB"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=s,this.enableShapeUniforms=Nt(this.outputShape.length);const u=o?e[1]:e[2],h=Math.ceil(u/2),d=o?"i * 2, rc.y":"rc.y, i * 2",p=r?"rc.z, i * 2":"i * 2, rc.z",f=o?["a.xxyy","a.zzww"]:["a.xxzz","a.yyww"],m=r?["b.xzxz","b.ywyw"]:["b.xyxy","b.zwzw"];let g="",x="";a&&(l?g=`vec4 activation(vec4 a) {
          vec4 b = getPreluActivationWeightsAtOutCoords();
          ${a}
        }`:c?g=`vec4 activation(vec4 a) {
          vec4 b = getLeakyreluAlphaAtOutCoords();
          ${a}
        }`:g=`vec4 activation(vec4 x) {
          ${a}
        }`,x="result = activation(result);");const b=i?"result += getBiasAtOutCoords();":"";i&&this.variableNames.push("bias"),l&&this.variableNames.push("preluActivationWeights"),c&&this.variableNames.push("leakyreluAlpha");let w="rc.x",y="rc.x";e[0]<t[0]?w=`imod(rc.x, ${e[0]})`:t[0]<e[0]&&(y=`imod(rc.x, ${t[0]})`),this.userCode=`
      ${g}
      // Don't use uniform for sharedDimensionPacked for performance.
      const float sharedDimension = ${h}.0;

      vec4 dot2x2ARowBCol(ivec3 rc) {
        vec4 result = vec4(0);
        int batchA = ${w};
        int batchB = ${y};
        for (int i = 0; i < ${h}; i++) {
          vec4 a = getMatrixA(batchA, ${d});
          vec4 b = getMatrixB(batchB, ${p});

          // These swizzled products need to be separately added.
          // See: https://github.com/tensorflow/tfjs/issues/1735
          result += (${f[0]} * ${m[0]});
          result += (${f[1]} * ${m[1]});
        }
        return result;
      }

      void main() {
        ivec3 rc = getOutputCoords();
        vec4 result = dot2x2ARowBCol(rc);

        ${b}

        ${x}

        setOutput(result);
      }
    `}}const em={REAL:"return areal * breal - aimag * bimag;",IMAG:"return areal * bimag + aimag * breal;"};class tm{constructor(e,t,s){this.variableNames=["AReal","AImag","BReal","BImag"],this.outputShape=ge(t,s),this.userCode=`
      float binaryOpComplex(
          float areal, float aimag, float breal, float bimag) {
        ${e}
      }

      void main() {
        float areal = getARealAtOutCoords();
        float aimag = getAImagAtOutCoords();
        float breal = getBRealAtOutCoords();
        float bimag = getBImagAtOutCoords();
        setOutput(binaryOpComplex(areal, aimag, breal, bimag));
      }
    `}}const nm="return a * b;";function bp(n){const{inputs:e,backend:t}=n,{a:s,b:o}=e,r=Gt(s.dtype,o.dtype);if(s.dtype==="complex64"){const a=t.texData.get(s.dataId),l=t.texData.get(o.dataId),c=new tm(em.REAL,s.shape,o.shape),u=new tm(em.IMAG,s.shape,o.shape),h=[{dataId:a.complexTensorInfos.real.dataId,dtype:a.complexTensorInfos.real.dtype,shape:s.shape},{dataId:a.complexTensorInfos.imag.dataId,dtype:a.complexTensorInfos.imag.dtype,shape:s.shape},{dataId:l.complexTensorInfos.real.dataId,dtype:l.complexTensorInfos.real.dtype,shape:o.shape},{dataId:l.complexTensorInfos.imag.dataId,dtype:l.complexTensorInfos.imag.dtype,shape:o.shape}],d=t.runWebGLProgram(c,h,"float32"),p=t.runWebGLProgram(u,h,"float32"),f=As({inputs:{real:d,imag:p},backend:t});return t.disposeIntermediateTensorInfo(d),t.disposeIntermediateTensorInfo(p),f}if(t.shouldExecuteOnCPU([s,o])){const a=t.texData.get(s.dataId),l=t.texData.get(o.dataId),[c,u]=tP(s.shape,o.shape,a.values,l.values,r),h=t.makeTensorInfo(u,r),d=t.texData.get(h.dataId);return d.values=c,h}let i;return W().getBool("WEBGL_PACK_BINARY_OPERATIONS")?i=new Qo(nm,s.shape,o.shape):i=new ao(nm,s.shape,o.shape),t.runWebGLProgram(i,[s,o],r)}const sB={kernelName:ii,backendName:"webgl",kernelFunc:bp};function oB(n,e,t){const s=[Po(n.shape),...Bo(n.shape)],o={dtype:n.dtype,shape:s,dataId:n.dataId},r=[Po(e),...Bo(e)],i=new Ey(r,s),a=!0,l=[s],c=t.runWebGLProgram(i,[o],n.dtype,l,a);return{dataId:c.dataId,shape:e,dtype:c.dtype}}function ne(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{shape:r}=s,i=t,a=q(o.shape),l=Em(r,a),c=q(l);k(a===c,()=>`The new shape (${l}) has ${c} elements and the old shape (${o.shape}) has ${a} elements. The new shape and old shape must have the same number of elements.`);const u=i.texData.get(o.dataId);return u.isPacked&&!Ka(o.shape,l)&&!(u.texture!==null&&Ka(u.shape,l))?oB(o,l,i):(i.incRef(o.dataId),{dataId:o.dataId,shape:l,dtype:o.dtype})}const rB={kernelName:Bl,backendName:"webgl",kernelFunc:ne};class sm{constructor(e,t){this.variableNames=["x"];const{windowSize:s,batchSize:o,inSize:r,outSize:i}=e;this.outputShape=[o,i];const a=Math.floor(s/4)*4,l=s%4;let c="sumValue += dot(values, ones);";if(t!=null){const h=1/t;c=`sumValue += dot(values * ${Eo(h)?h.toPrecision(2):h}, ones);`}let u="";r%s>0&&(u=`
        if (inIdx < 0 || inIdx >= ${r}) {
          return 0.0;
        }
      `),this.userCode=`
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float getValue(int batch, int inIdx) {
        ${u}
        return getX(batch, inIdx);
      }

      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = outIdx * ${s};

        float sumValue = 0.0;

        for (int i = 0; i < ${a}; i += 4) {
          int inIdx = inOffset + i;
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            getValue(batch, inIdx + 3)
          );

          ${c}
        }

        int inIdx = inOffset + ${a};
        if (${l===1}) {
          vec4 values = vec4(getValue(batch, inIdx), 0.0, 0.0, 0.0);

          ${c}
        } else if (${l===2}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1), 0.0, 0.0);

          ${c}
        } else if (${l===3}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2), 0.0);

          ${c}
        }
        setOutput(sumValue);
      }
    `}}class iB{constructor(e,t){this.variableNames=["x"];const{windowSize:s,batchSize:o,inSize:r,outSize:i}=e;this.outputShape=[o,i];let a="0.0",l="";t==="prod"?a="1.0":t==="min"?(a="1.0 / 1e-20",l="min"):t==="max"&&(a="-1.0 / 1e-20",l="max");let c=`${t}(${t}(${t}(minMaxValue[0], minMaxValue[1]), minMaxValue[2]), minMaxValue[3])`;t==="sum"?c="sumValue":t==="prod"?c="prodValue":t==="all"?c="allValue":t==="any"&&(c="anyValue");const u=Math.floor(s/4)*4,h=s%4;let d=`
      if (${t==="sum"}) {
        sumValue += dot(values, ones);
      } else if (${t==="prod"}) {
        vec2 tmp = vec2(values[0], values[1]) * vec2(values[2], values[3]);
        prodValue *= tmp[0] * tmp[1];
      } else {
        minMaxValue = ${l}(values, minMaxValue);
        if (${t==="min"} || ${t==="max"}) {
          minMaxValue = ${l}(values, minMaxValue);
          bvec4 isNaN = isnan(values);
          if (isNaN.r || isNaN.g || isNaN.b || isNaN.a) {
            minMaxValue = vec4(NAN);
          }
        }
      }
    `,p="vec4";t==="all"?(a="1.0",d=`
        bool reducedAllValue = all(values);
        float floatedReducedAllValue = float(reducedAllValue);
        allValue = float(allValue >= 1.0 && floatedReducedAllValue >= 1.0);
      `,p="bvec4"):t==="any"&&(a="0.0",d=`
        bool reducedAnyValue = any(values);
        float floatedReducedAnyValue = float(reducedAnyValue);
        anyValue = float(anyValue >= 1.0 || floatedReducedAnyValue >= 1.0);
      `,p="bvec4");let f="";r%s>0&&(f=`
        if (inIdx < 0 || inIdx >= ${r}) {
          return initializationValue;
        }
      `),this.userCode=`
      const float initializationValue = ${a};
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float getValue(int batch, int inIdx) {
        ${f}
        return getX(batch, inIdx);
      }

      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = outIdx * ${s};

        vec4 minMaxValue = vec4(${a});
        float prodValue = 1.0;
        float sumValue = 0.0;
        float allValue = 1.0;
        float anyValue = 0.0;

        for (int i = 0; i < ${u}; i += 4) {
          int inIdx = inOffset + i;
          ${p} values = ${p}(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            getValue(batch, inIdx + 3)
          );

          ${d}
        }

        int inIdx = inOffset + ${u};
        if (${h===1}) {
          ${p} values = ${p}(
            getValue(batch, inIdx),
            initializationValue,
            initializationValue,
            initializationValue
          );

          ${d}
        } else if (${h===2}) {
          ${p} values = ${p}(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            initializationValue,
            initializationValue
          );

          ${d}
        } else if (${h===3}) {
          ${p} values = ${p}(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            initializationValue
          );

          ${d}
        }
        setOutput(${c});
      }
    `}}function aB(n){const e=[];for(;e.length===0||e[e.length-1].outSize!==1;){const t=e.length?e[e.length-1].outSize:n[1],s=ic(t);e.push({inSize:t,windowSize:s,outSize:Math.ceil(t/s)})}return e}function bo(n,e,t,s){const o=aB(n.shape);let r=n;for(let i=0;i<o.length;i++){const{inSize:a,windowSize:l,outSize:c}=o[i];let u,h;t==="mean"?u=i===0?new sm({windowSize:l,inSize:a,batchSize:n.shape[0],outSize:c},a):new sm({windowSize:l,inSize:a,batchSize:n.shape[0],outSize:c}):u=new iB({windowSize:l,inSize:a,batchSize:n.shape[0],outSize:c},t),h=r,r=s.runWebGLProgram(u,[r],e),h.dataId!==n.dataId&&s.disposeIntermediateTensorInfo(h)}return r}class lB{constructor(e,t){this.variableNames=["A"];const s=new Array(e.length);for(let i=0;i<s.length;i++)s[i]=e[t[i]];this.outputShape=s,this.rank=s.length;const o=_e(this.rank),r=cB(t);this.userCode=`
    void main() {
      ${o} resRC = getOutputCoords();
      setOutput(getA(${r}));
    }
    `}}function cB(n){const e=n.length;if(e>6)throw Error(`Transpose for rank ${e} is not yet supported`);const t=["resRC.x","resRC.y","resRC.z","resRC.w","resRC.u","resRC.v"],s=new Array(e);for(let o=0;o<n.length;o++)s[n[o]]=t[o];return s.join()}class uB{constructor(e,t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0;const s=new Array(e.length);for(let u=0;u<s.length;u++)s[u]=e[t[u]];if(this.outputShape=s,this.rank=s.length,this.rank>6)throw Error(`Packed transpose for rank ${this.rank} is not yet supported.`);const o=_e(this.rank),r=Ty("rc",this.rank),i=new Array(this.rank);for(let u=0;u<t.length;u++)i[t[u]]=r[u];const a=`vec2(${i.slice(-2).join()})`,l=`++${r[this.rank-1]} < ${s[this.rank-1]}`,c=`getChannel(getA(${i.join()}), ${a})`;this.userCode=`
    void main() {
      ${o} rc = getOutputCoords();
      vec4 result = vec4(0.);
      result[0] = ${c};
      if(${l}) {
        result[1] = ${c};
      }
      --${r[this.rank-1]};
      if(++${r[this.rank-2]} < ${s[this.rank-2]}) {
        result[2] = ${c};
        if(${l}) {
          result[3] = ${c};
        }
      }
      setOutput(result);
    }
    `}}function $c(n,e,t){const s=W().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new uB(n.shape,e):new lB(n.shape,e);return t.runWebGLProgram(s,[n],n.dtype)}function hB(n,e,t,s){const o=e,r=n.shape.length,i=Ce(o,n.shape);let a=i;const l=Ke(a,r),c=l!=null;let u=n;c&&(u=$c(n,l,s),a=Qe(a.length,r)),wt("sum",a,r);const[h,d]=mt(u.shape,a);let p=h;t&&(p=ot(h,i));const f=q(d),g=q(n.shape)/f,x=ne({inputs:{x:u},attrs:{shape:[g,f]},backend:s}),b=Eh(n.dtype),w=bo(x,b,"sum",s),y=ne({inputs:{x:w},attrs:{shape:p},backend:s});return s.disposeIntermediateTensorInfo(x),s.disposeIntermediateTensorInfo(w),c&&s.disposeIntermediateTensorInfo(u),y}function vc(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s;return hB(o,r,i,t)}const dB={kernelName:Hl,backendName:"webgl",kernelFunc:vc};function At(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{perm:r}=s,i=t,a=o.shape.length,l=new Array(a);for(let u=0;u<l.length;u++)l[u]=o.shape[r[u]];let c;if(i.shouldExecuteOnCPU([o])){const h=i.texData.get(o.dataId).values,d=gp(h,o.shape,o.dtype,r,l);c=i.makeTensorInfo(l,o.dtype);const p=i.texData.get(c.dataId);p.values=d}else c=$c(o,r,i);return c}const pB={kernelName:ko,backendName:"webgl",kernelFunc:At};const _y=1e3;function Xa({a:n,b:e,transposeA:t,transposeB:s,backend:o,bias:r=null,preluActivationWeights:i=null,leakyreluAlpha:a=0,activation:l=null}){const c=n.shape.length,u=e.shape.length,h=t?n.shape[c-2]:n.shape[c-1],d=s?e.shape[u-1]:e.shape[u-2],p=t?n.shape[c-1]:n.shape[c-2],f=s?e.shape[u-2]:e.shape[u-1],m=n.shape.slice(0,-2),g=e.shape.slice(0,-2),x=q(m),b=q(g),y=ge(n.shape.slice(0,-2),e.shape.slice(0,-2)).concat([p,f]);k(h===d,()=>`Error in matMul: inner shapes (${h}) and (${d}) of Tensors with shapes ${n.shape} and ${e.shape} and transposeA=${t} and transposeB=${s} must match.`);const C=t?[x,h,p]:[x,p,h],v=s?[b,f,d]:[b,d,f],N=ne({inputs:{x:n},backend:o,attrs:{shape:C}}),T=ne({inputs:{x:e},backend:o,attrs:{shape:v}}),S=[N,T],I=Math.max(x,b),$=t?N.shape[1]:N.shape[2],R=r!=null,O=i!=null,P=l==="leakyrelu",M=l!=null?Nr(l,!0):null,z=R||O||P||M!=null;let H;if((p===1||f===1)&&$>_y&&z===!1){let j=N,K=T;t&&(j=At({inputs:{x:N},backend:o,attrs:{perm:[0,2,1]}}),S.push(j)),s&&(K=At({inputs:{x:T},backend:o,attrs:{perm:[0,2,1]}}),S.push(K));const X=f!==1,Z=f===1;let J=j;X&&(J=ne({inputs:{x:j},backend:o,attrs:{shape:[I,$,1]}}),S.push(J));const te=f===1?2:1;let ee=K;Z&&(ee=ne({inputs:{x:K},backend:o,attrs:{shape:[I,1,$]}}),S.push(ee));const re=bp({inputs:{a:J,b:ee},backend:o});H=vc({inputs:{x:re},backend:o,attrs:{axis:te,keepDims:!0}}),S.push(re)}else{const j=Gt(n.dtype,e.dtype),K=new Oy(C,v,[I,p,f],t,s,R,M,O,P),X=[N,T];if(r!=null&&X.push(r),O&&X.push(i),P){const Z=o.makeTensorInfo([],"float32",vs(a,"float32"));X.push(Z),S.push(Z)}H=o.runWebGLProgram(K,X,j)}const U=ne({inputs:{x:H},backend:o,attrs:{shape:y}});S.push(H);for(const j of S)o.disposeIntermediateTensorInfo(j);return U}function fB(n){const{inputs:e,backend:t,attrs:s}=n,{a:o,b:r,bias:i,preluActivationWeights:a}=e,{transposeA:l,transposeB:c,activation:u,leakyreluAlpha:h}=s;return Xa({a:o,b:r,transposeA:l,transposeB:c,backend:t,bias:i,preluActivationWeights:a,leakyreluAlpha:h,activation:u})}const mB={kernelName:Ia,backendName:"webgl",kernelFunc:fB};const om="return abs(x);";function gB(n){const{inputs:e,backend:t}=n,{x:s}=e;if(t.shouldExecuteOnCPU([s])&&s.dtype!=="complex64"){const r=t.texData.get(s.dataId),i=Sy(r.values);return t.makeTensorInfo(s.shape,s.dtype,i)}let o;return W().getBool("WEBGL_PACK_UNARY_OPERATIONS")?o=new hs(s.shape,om):o=new Dn(s.shape,om),t.runWebGLProgram(o,[s],s.dtype)}const xB={kernelName:Ja,backendName:"webgl",kernelFunc:gB};const bB=hn+`
  if (abs(x) > 1.) {
    return NAN;
  }
  return acos(x);
`,yB=Se({opSnippet:bB}),wB={kernelName:Dr,backendName:"webgl",kernelFunc:yB};const CB=hn+`
  if (x < 1.0) return NAN;
return log(x + sqrt(x * x - 1.0));`,$B=Se({opSnippet:CB}),vB={kernelName:Ar,backendName:"webgl",kernelFunc:$B};const rm="return a + b;",IB=Ct({opSnippet:rm,packedOpSnippet:rm,supportsComplex:!0,cpuKernelImpl:O3}),kB={kernelName:Wo,backendName:"webgl",kernelFunc:IB};class SB{constructor(e,t){this.outputShape=[],this.outputShape=e,this.variableNames=t.map((r,i)=>`T${i}`);const s=[];this.variableNames.forEach(r=>{s.push(`float v${r} = get${r}AtOutCoords();`)});const o=this.variableNames.map(r=>`v${r}`).join(" + ");this.userCode=`
      void main() {
        ${s.join(`
        `)}

        float result = ${o};
        setOutput(result);
      }
    `}}class NB{constructor(e,t){this.outputShape=[],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=e,this.variableNames=t.map((r,i)=>`T${i}`);const s=[];this.variableNames.forEach(r=>{s.push(`vec4 v${r} = get${r}AtOutCoords();`)});const o=this.variableNames.map(r=>`v${r}`).join(" + ");this.userCode=`
      void main() {
        ${s.join(`
        `)}

        vec4 result = ${o};
        setOutput(result);
      }
    `}}function wa(n){const{inputs:e,backend:t}=n,s=e;if(s.length===1)return jt({inputs:{x:s[0]},backend:t});if(s.length>W().getNumber("WEBGL_MAX_TEXTURES_IN_SHADER")){const l=Math.floor(s.length/2),c=wa({inputs:s.slice(0,l),backend:t}),u=wa({inputs:s.slice(l),backend:t});return wa({inputs:[c,u],backend:t})}const o=s.map(l=>l.dtype).reduce((l,c)=>Gt(l,c)),r=s.map(l=>l.shape),a=W().getBool("WEBGL_PACK")?new NB(s[0].shape,r):new SB(s[0].shape,r);return t.runWebGLProgram(a,s,o)}const TB={kernelName:Wu,backendName:"webgl",kernelFunc:wa};function EB(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s,a=o.shape.length,l=Ce(r,o.shape);let c=l;const u=Ke(c,a);let h=o;u!=null&&(h=At({inputs:{x:o},backend:t,attrs:{perm:u}}),c=Qe(c.length,a)),wt("all",c,a);const[d,p]=mt(h.shape,c),f=q(p),m=ne({inputs:{x:h},backend:t,attrs:{shape:[-1,f]}}),g=bo(m,m.dtype,"all",t);let x;if(i){const b=ot(d,l);x=ne({inputs:{x:g},backend:t,attrs:{shape:b}})}else x=ne({inputs:{x:g},backend:t,attrs:{shape:d}});return t.disposeIntermediateTensorInfo(m),t.disposeIntermediateTensorInfo(g),u!=null&&t.disposeIntermediateTensorInfo(h),x}const RB={kernelName:Uu,backendName:"webgl",kernelFunc:EB};function DB(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s,a=o.shape.length,l=Ce(r,o.shape);let c=l;const u=Ke(c,a);let h=o;u!=null&&(h=At({inputs:{x:o},backend:t,attrs:{perm:u}}),c=Qe(c.length,a)),wt("any",c,a);const[d,p]=mt(h.shape,c),f=q(p),m=ne({inputs:{x:h},backend:t,attrs:{shape:[-1,f]}}),g=bo(m,m.dtype,"any",t);let x;if(i){const b=ot(d,l);x=ne({inputs:{x:g},backend:t,attrs:{shape:b}})}else x=ne({inputs:{x:g},backend:t,attrs:{shape:d}});return t.disposeIntermediateTensorInfo(m),t.disposeIntermediateTensorInfo(g),u!=null&&t.disposeIntermediateTensorInfo(h),x}const AB={kernelName:Gu,backendName:"webgl",kernelFunc:DB};class FB{constructor(e,t,s){this.variableNames=["A"];const{windowSize:o,batchSize:r,outSize:i}=e;s||this.variableNames.push("bestIndicesA"),this.outputShape=[r,i];const a=t==="max"?">":"<",l=s?"inOffset + i;":"round(getBestIndicesA(batch, inOffset + i));";this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = outIdx * ${o};

        int bestIndex = inOffset;
        float bestValue = getA(batch, bestIndex);

        for (int i = 0; i < ${o}; i++) {
          int inIdx = ${l};
          float candidate = getA(batch, inIdx);
          if (candidate ${a} bestValue) {
            bestValue = candidate;
            bestIndex = inIdx;
          }
        }
        setOutput(float(bestIndex));
      }
    `}}class OB{constructor(e,t,s,o){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,k(e.length>2,()=>`Packed arg${s.charAt(0).toUpperCase()+s.slice(1)} supports only inputs with rank above 2.`);const r=e[e.length-1],i=Math.ceil(r/t);this.outputShape=e.slice(0,-1),i>1&&this.outputShape.push(i),o||this.variableNames.push("bestIndicesA");const a=this.outputShape,l=a.length,c=_e(l),u=Rt("coords",l);let h,d;if(i===1){d=l+1;const T=_e(d);h=`
        ${T} sourceLocR = ${T}(${u.join()}, 0);
        ++${u[l-1]};
        ${T} sourceLocG = ${T}(${u.join()}, 0);
        ++${u[l-2]};
        ${T} sourceLocA = ${T}(${u.join()}, 0);
        --${u[l-1]};
        ${T} sourceLocB = ${T}(${u.join()}, 0);
        --${u[l-2]};`}else d=l,h=`
        ${c} sourceLocR = coords;
        ++${u[l-1]};
        ${c} sourceLocG = coords;
        ++${u[l-2]};
        ${c} sourceLocA = coords;
        --${u[l-1]};
        ${c} sourceLocB = coords;
        --${u[l-2]};`;const p=["x","y","z","w","u","v"].slice(0,d),f="."+p[d-1],m=p.map(T=>"int "+T),g=Rt("sourceLocR",d-1).concat("inIdx.r"),x=Rt("sourceLocG",d-1).concat("inIdx.g"),b=Rt("sourceLocB",d-1).concat("inIdx.b"),w=Rt("sourceLocA",d-1).concat("inIdx.a"),y=s==="max"?"greaterThan":"lessThan",C=o?"":`
          inIdx = round(vec4(getBestIndicesAChannel(${g.join()}),
                             getBestIndicesAChannel(${x.join()}),
                             getBestIndicesAChannel(${b.join()}),
                             getBestIndicesAChannel(${w.join()})));`,v=`vec4(
            getAChannel(${g.join()}),
            hasNextCol ? getAChannel(${x.join()}) : 0.,
            hasNextRow ? getAChannel(${b.join()}) : 0.,
            hasNextRow && hasNextCol ? getAChannel(${w.join()}) : 0.)`,N=o?"":`
      float getBestIndicesAChannel(${m.join()}) {
        return getChannel(getBestIndicesA(${p.join()}),
                                          vec2(${p.slice(-2).join()}));
      }`;this.userCode=`
      float getAChannel(${m.join()}) {
        return getChannel(getA(${p.join()}),
                               vec2(${p.slice(-2).join()}));
      }
      ${N}
      void main() {
        ${c} coords = getOutputCoords();
        bool hasNextCol = ${u[l-1]} < ${a[l-1]-1};
        bool hasNextRow = ${u[l-2]} < ${a[l-2]-1};
        ${h}
        ivec4 srcIdx = ivec4(sourceLocR${f}, sourceLocG${f},
          sourceLocB${f}, sourceLocA${f}) * ${t};
        ivec4 inIdx = srcIdx;
        vec4 bestIndex = vec4(inIdx);
        vec4 bestValue = ${v};

        for (int i = 0; i < ${t}; i++) {
          inIdx = srcIdx;
          ${C}
          vec4 candidate = ${v};
          bvec4 nan = isnan(candidate);
          bvec4 replace = bvec4(
            vec4(${y}(candidate, bestValue)) * (vec4(1.0) - vec4(nan)));

          bestValue = vec4(replace.x  ? candidate.x : bestValue.x,
                           replace.y  ? candidate.y : bestValue.y,
                           replace.z  ? candidate.z : bestValue.z,
                           replace.w  ? candidate.w : bestValue.w);
          bestIndex = mix(bestIndex, vec4(inIdx), vec4(replace));
          srcIdx++;
        }
        setOutput(bestIndex);
      }
    `}}function Ly(n,e,t,s=null){let o=e.shape[0],r=e.shape[1];s!=null&&(o=s.shape[0],r=s.shape[1]);const i=ic(r),a={windowSize:i,inSize:r,batchSize:o,outSize:Math.ceil(r/i)},l=new FB(a,t,s==null),c=[e];s!=null&&c.push(s);const u=n.runWebGLProgram(l,c,"int32");if(u.shape[1]===1)return u;const h=Ly(n,e,t,u);return n.disposeIntermediateTensorInfo(u),h}function My(n,e,t,s=null){const o=s!=null?s.shape:e.shape,r=o[o.length-1],i=ic(r),a=new OB(o,i,t,s==null),l=s==null?[e]:[e,s],c=n.runWebGLProgram(a,l,"int32");if(c.shape.length===e.shape.length){const u=My(n,e,t,c);return n.disposeIntermediateTensorInfo(c),u}return c}function Py(n,e,t,s){const o=[t];if(wt("arg"+s.charAt(0).toUpperCase()+s.slice(1),o,e.shape.length),!W().getBool("WEBGL_PACK_REDUCE")||e.shape.length<=2){const r=[],i=n.texData.get(e.dataId),a=i!==null&&i.isPacked;let l=e;a&&(l=n.unpackTensor(e),r.push(l));const[c,u]=mt(l.shape,o),h=q(u),d=ne({inputs:{x:l},backend:n,attrs:{shape:[-1,h]}});r.push(d);const p=Ly(n,d,s);r.push(p);const f=ne({inputs:{x:p},backend:n,attrs:{shape:c}});return r.forEach(m=>n.disposeIntermediateTensorInfo(m)),f}return My(n,e,s)}function _B(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r}=s;let i=Ce(r,o.shape);const a=Ke(i,o.shape.length);let l=o;const c=[];a!=null&&(l=At({inputs:{x:o},backend:t,attrs:{perm:a}}),c.push(l),i=Qe(i.length,l.shape.length)),wt("argMax",[i[0]],l.shape.length);const u=Py(t,l,i[0],"max");return c.forEach(h=>t.disposeIntermediateTensorInfo(h)),u}const LB={kernelName:Qa,backendName:"webgl",kernelFunc:_B};function MB(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r}=s;let i=Ce(r,o.shape);const a=Ke(i,o.shape.length);let l=o;const c=[];a!=null&&(l=At({inputs:{x:o},backend:t,attrs:{perm:a}}),c.push(l),i=Qe(i.length,l.shape.length)),wt("argMin",[i[0]],l.shape.length);const u=Py(t,l,i[0],"min");return c.forEach(h=>t.disposeIntermediateTensorInfo(h)),u}const PB={kernelName:el,backendName:"webgl",kernelFunc:MB};const BB=hn+`
  if (abs(x) > 1.) {
    return NAN;
  }
  return asin(x);
`,zB=Se({opSnippet:BB}),VB={kernelName:Fr,backendName:"webgl",kernelFunc:zB};const WB=hn+"return log(x + sqrt(x * x + 1.0));",UB=Se({opSnippet:WB}),GB={kernelName:Or,backendName:"webgl",kernelFunc:UB};const HB=hn+`
  return atan(x);
`,jB=Se({opSnippet:HB}),qB={kernelName:_r,backendName:"webgl",kernelFunc:jB};const KB=xp+`
  return atan(a, b);
`,XB=`
  vec4 result = atan(a, b);
  bvec4 isNaNA = isnan(a);
  bvec4 isNaNB = isnan(b);
  bvec4 isNaN = bvec4(isNaNA.x || isNaNB.x, isNaNA.y || isNaNB.y, isNaNA.z || isNaNB.z, isNaNA.w || isNaNB.w);
  `+xo+`
  return result;
`,YB=Ct({opSnippet:KB,packedOpSnippet:XB}),ZB={kernelName:Mr,backendName:"webgl",kernelFunc:YB};const JB=hn+`
  if ((x < -1.0) || (x > 1.0)) return NAN;
return (log(1.0 + x) - log(1.0 - x)) / 2.0;`,QB=Se({opSnippet:JB}),ez={kernelName:Lr,backendName:"webgl",kernelFunc:QB};class Tr{constructor(e,t,s,o=!1,r=!1){if(this.variableNames=["x"],t==="avg"&&s)throw new Error("Cannot compute positions for average pool.");const i=e.filterWidth,a=e.strideHeight,l=e.strideWidth,c=e.dilationHeight,u=e.dilationWidth,h=e.effectiveFilterHeight,d=e.effectiveFilterWidth,p=e.padInfo.top,f=e.padInfo.left;this.outputShape=e.outShape;const m=t==="avg",g=`((batch  * ${e.inHeight} + xR) * ${e.inWidth} + xC) * ${e.inChannels} + d`,x=`(xR * ${e.inWidth} + xC) * ${e.inChannels} + d`;let b="0.0";if(m||(b="-1.0 / 1e-20"),s){this.userCode=`
        const ivec2 strides = ivec2(${a}, ${l});
        const ivec2 pads = ivec2(${p}, ${f});

        void main() {
          ivec4 coords = getOutputCoords();
          int batch = coords[0];
          int d = coords[3];

          ivec2 xRCCorner = coords.yz * strides - pads;
          int xRCorner = xRCCorner.x;
          int xCCorner = xRCCorner.y;

          // max/min x(?, ?, d) to get y(yR, yC, d).
          // ? = to be determined
          float minMaxValue = 0.0;
          float minMaxValueFound = 0.0;
          int minMaxPosition = 0;
          float avgValue = 0.0;

          for (int wR = 0; wR < ${h};
              wR += ${c}) {
            int xR = xRCorner + wR;

            if (xR < 0 || xR >= ${e.inHeight}) {
              continue;
            }

            for (int wC = 0; wC < ${d};
                wC += ${u}) {
              int xC = xCCorner + wC;

              if (xC < 0 || xC >= ${e.inWidth}) {
                continue;
              }

              float value = getX(batch, xR, xC, d);

              // If a min / max value has already been found, use it. If not,
              // use the current value.
              float currMinMaxValue = mix(
                  value, minMaxValue, minMaxValueFound);
              if (value >= currMinMaxValue) {
                minMaxValue = value;
                minMaxValueFound = 1.0;
                minMaxPosition = ${o?r?g:x:`wR * ${d} + wC`};
              }
            }
          }
          setOutput(float(minMaxPosition));
        }
      `;return}const w="max";let y=`${t}(${t}(${t}(minMaxValue[0], minMaxValue[1]), minMaxValue[2]), minMaxValue[3])`;t==="avg"&&(y="avgValue / max(count, 1.0)");const C=Math.floor(i/4)*4,v=i%4,N=`
      if (${m}) {
        avgValue += dot(values, ones);
      } else {
        minMaxValue = ${w}(values, minMaxValue);
      }
    `;this.userCode=`
      const ivec2 strides = ivec2(${a}, ${l});
      const ivec2 pads = ivec2(${p}, ${f});
      const float initializationValue = ${b};
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float count = 0.0;

      float getValue(int batch, int xR, int xC, int d) {
        if (xC < 0 || xC >= ${e.inWidth}) {
          return initializationValue;
        }
        count += 1.0;
        return getX(batch, xR, xC, d);
      }

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d = coords[3];

        ivec2 xRCCorner = coords.yz * strides - pads;
        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        // max/min x(?, ?, d) to get y(yR, yC, d).
        // ? = to be determined
        vec4 minMaxValue = vec4(${b});
        float avgValue = 0.0;
        count = 0.0;

        for (int wR = 0; wR < ${h};
            wR += ${c}) {
          int xR = xRCorner + wR;

          if (xR < 0 || xR >= ${e.inHeight}) {
            continue;
          }

          for (int wC = 0; wC < ${C}; wC += 4) {
            int xC = xCCorner + wC * ${u};

            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              getValue(batch, xR, xC + ${u}, d),
              getValue(batch, xR, xC + 2 * ${u}, d),
              getValue(batch, xR, xC + 3 * ${u}, d)
            );

            ${N}
          }

          int xC = xCCorner + ${C};
          if (${v===1}) {
            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              initializationValue,
              initializationValue,
              initializationValue
            );

            ${N}
          } else if (${v===2}) {
            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              getValue(batch, xR, xC + ${u}, d),
              initializationValue,
              initializationValue
            );

            ${N}
          } else if (${v===3}) {
            vec4 values = vec4(
              getValue(batch, xR, xC, d),
              getValue(batch, xR, xC + ${u}, d),
              getValue(batch, xR, xC + 2 * ${u}, d),
              initializationValue
            );

            ${N}
          }
        }
        setOutput(${y});
      }
    `}}class yp{constructor(e,t,s,o=!1,r=!1){if(this.variableNames=["x"],t==="avg"&&s)throw new Error("Cannot compute positions for average pool.");const i=e.filterWidth,a=e.strideDepth,l=e.strideHeight,c=e.strideWidth,u=e.dilationDepth,h=e.dilationHeight,d=e.dilationWidth,p=e.effectiveFilterDepth,f=e.effectiveFilterHeight,m=e.effectiveFilterWidth,g=e.padInfo.front,x=e.padInfo.top,b=e.padInfo.left;this.outputShape=e.outShape;const w=t==="avg";let y="0.0";if(w||(y="-1.0 / 1e-20"),s){this.userCode=`
        const ivec3 strides =
            ivec3(${a}, ${l}, ${c});
        const ivec3 pads = ivec3(${g}, ${x}, ${b});

        void main() {
          ivec5 coords = getOutputCoords();
          int batch = coords.x;
          int ch = coords.u;

          ivec3 xCorner = ivec3(coords.y, coords.z, coords.w) * strides - pads;
          int xDCorner = xCorner.x;
          int xRCorner = xCorner.y;
          int xCCorner = xCorner.z;

          // max/min x(?, ?, ?, ch) to get y(yD, yR, yC, ch).
          // ? = to be determined
          float minMaxValue = 0.0;
          float minMaxValueFound = 0.0;
          int minMaxPosition = 0;

          for (int wD = 0; wD < ${p};
              wD += ${u}) {
            int xD = xDCorner + wD;

            if (xD < 0 || xD >= ${e.inDepth}) {
              continue;
            }

            for (int wR = 0; wR < ${f};
                wR += ${h}) {
              int xR = xRCorner + wR;

              if (xR < 0 || xR >= ${e.inHeight}) {
                continue;
              }

              for (int wC = 0; wC < ${m};
                  wC += ${d}) {
                int xC = xCCorner + wC;

                if (xC < 0 || xC >= ${e.inWidth}) {
                  continue;
                }

                float value = getX(batch, xD, xR, xC, ch);

                // If a min / max value has already been found, use it. If not,
                // use the current value.
                float currMinMaxValue = mix(
                    value, minMaxValue, minMaxValueFound);
                if (value >= currMinMaxValue) {
                  minMaxValue = value;
                  minMaxValueFound = 1.0;
                  minMaxPosition = ${o?r?`(((batch * ${e.inDepth} + xD) * ${e.inHeight} + xR) * ${e.inWidth} + xC) * ${e.inChannels} + ch`:`((xD * ${e.inHeight} + xR) * ${e.inWidth} + xC) * ${e.inChannels} + ch`:`wD * ${f} * ${m} +
                      wR * ${m} + wC`};
                }
              }
            }
          }
          setOutput(float(minMaxPosition));
        }
      `;return}const C="max";let v=`${t}(${t}(${t}(minMaxValue[0], minMaxValue[1]), minMaxValue[2]), minMaxValue[3])`;t==="avg"&&(v="avgValue / max(count, 1.0)");const N=Math.floor(i/4)*4,T=i%4,S=`
      if (${w}) {
        avgValue += dot(values, ones);
      } else {
        minMaxValue = ${C}(values, minMaxValue);
      }
    `;this.userCode=`
      const ivec3 strides =
        ivec3(${a}, ${l}, ${c});
      const ivec3 pads = ivec3(${g}, ${x}, ${b});
      const float initializationValue = ${y};
      const vec4 ones = vec4(1.0, 1.0, 1.0, 1.0);

      float count = 0.0;

      float getValue(int batch, int xD, int xR, int xC, int ch) {
        if (xC < 0 || xC >= ${e.inWidth}) {
          return initializationValue;
        }
        count += 1.0;
        return getX(batch, xD, xR, xC, ch);
      }

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int ch = coords.u;

        ivec3 xCorner = ivec3(coords.y, coords.z, coords.w) * strides - pads;
        int xDCorner = xCorner.x;
        int xRCorner = xCorner.y;
        int xCCorner = xCorner.z;

        // max/min x(?, ?, ?, d) to get y(yD, yR, yC, ch).
        // ? = to be determined
        vec4 minMaxValue = vec4(${y});
        float avgValue = 0.0;
        count = 0.0;

        for (int wD = 0; wD < ${p};
            wD += ${u}) {
          int xD = xDCorner + wD;

          if (xD < 0 || xD >= ${e.inDepth}) {
            continue;
          }

          for (int wR = 0; wR < ${f};
            wR += ${h}) {
            int xR = xRCorner + wR;

            if (xR < 0 || xR >= ${e.inHeight}) {
              continue;
            }

            for (int wC = 0; wC < ${N}; wC += 4) {
              int xC = xCCorner + wC * ${d};

              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                getValue(batch, xD, xR, xC + ${d}, ch),
                getValue(batch, xD, xR, xC + 2 * ${d}, ch),
                getValue(batch, xD, xR, xC + 3 * ${d}, ch)
              );

              ${S}
            }

            int xC = xCCorner + ${N};
            if (${T===1}) {
              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                initializationValue,
                initializationValue,
                initializationValue
              );

              ${S}
            } else if (${T===2}) {
              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                getValue(batch, xD, xR, xC + ${d}, ch),
                initializationValue,
                initializationValue
              );

              ${S}
            } else if (${T===3}) {
              vec4 values = vec4(
                getValue(batch, xD, xR, xC, ch),
                getValue(batch, xD, xR, xC + ${d}, ch),
                getValue(batch, xD, xR, xC + 2 * ${d}, ch),
                initializationValue
              );

              ${S}
            }
          }
        }
        setOutput(${v});
      }
    `}}function tz(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e;qi(o,"avgPool");const{filterSize:r,strides:i,pad:a,dimRoundingMode:l}=s,c=1;k(kt(i,c),()=>`Error in avgPool: Either strides or dilations must be 1. Got strides ${i} and dilations '${c}'`);const u=cn(o.shape,r,i,c,a,l);if(u.filterWidth===1&&u.filterHeight===1&&Re(u.inShape,u.outShape))return jt({inputs:{x:o},backend:t});const h=new Tr(u,"avg",!1);return t.runWebGLProgram(h,[o],"float32")}const nz={kernelName:tl,backendName:"webgl",kernelFunc:tz};function sz(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{filterSize:r,strides:i,pad:a,dimRoundingMode:l,dataFormat:c}=s,u=[1,1,1],h=es(o.shape,r,i,u,a,l,c),d=new yp(h,"avg",!1);return t.runWebGLProgram(d,[o],"float32")}const oz={kernelName:nl,backendName:"webgl",kernelFunc:sz};class rz{constructor(e){this.variableNames=["dy"],this.outputShape=e.inShape;const t=e.filterHeight,s=e.filterWidth,o=e.strideHeight,r=e.strideWidth,i=e.dilationHeight,a=e.dilationWidth,l=e.effectiveFilterHeight,c=e.effectiveFilterWidth,u=l-1-e.padInfo.top,h=c-1-e.padInfo.left,d=1/(t*s);this.userCode=`
      const ivec2 pads = ivec2(${u}, ${h});
      const float avgMultiplier = float(${d});

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];

        ivec2 dyRCCorner = coords.yz - pads;
        int dyRCorner = dyRCCorner.x;
        int dyCCorner = dyRCCorner.y;

        // Convolve dy(?, ?, d) with pos mask(:, :, d) to get dx(xR, xC, d).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${l};
            wR += ${i}) {
          float dyR = float(dyRCorner + wR) / ${o}.0;

          if (dyR < 0.0 || dyR >= ${e.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          for (int wC = 0; wC < ${c};
            wC+= ${a}) {
            float dyC = float(dyCCorner + wC) / ${r}.0;

            if (dyC < 0.0 || dyC >= ${e.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            float dyValue = getDy(b, idyR, idyC, d);

            dotProd += dyValue * avgMultiplier;
          }
        }
        setOutput(dotProd);
      }
    `}}class iz{constructor(e){this.variableNames=["dy"],this.outputShape=e.inShape;const t=e.filterDepth,s=e.filterHeight,o=e.filterWidth,r=e.strideDepth,i=e.strideHeight,a=e.strideWidth,l=e.dilationDepth,c=e.dilationHeight,u=e.dilationWidth,h=e.effectiveFilterDepth,d=e.effectiveFilterHeight,p=e.effectiveFilterWidth,f=h-1-e.padInfo.front,m=d-1-e.padInfo.top,g=p-1-e.padInfo.left,x=1/(t*s*o);this.userCode=`
      const ivec3 pads = ivec3(${f}, ${m}, ${g});
      const float avgMultiplier = float(${x});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int ch = coords.u;

        ivec3 dyCorner = ivec3(coords.y, coords.z, coords.w) - pads;
        int dyDCorner = dyCorner.x;
        int dyRCorner = dyCorner.y;
        int dyCCorner = dyCorner.z;

        // Convolve dy(?, ?, ?, d) with pos mask(:, :, :, ch) to get
        // dx(xD, xR, xC, ch).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;

        for (int wD = 0; wD < ${h};
            wD += ${l}) {
          float dyD = float(dyDCorner + wD) / ${r}.0;

          if (dyD < 0.0 || dyD >= ${e.outDepth}.0 || fract(dyD) > 0.0) {
            continue;
          }
          int idyD = int(dyD);

          for (int wR = 0; wR < ${d};
              wR += ${c}) {
            float dyR = float(dyRCorner + wR) / ${i}.0;

            if (dyR < 0.0 || dyR >= ${e.outHeight}.0 ||
                fract(dyR) > 0.0) {
              continue;
            }
            int idyR = int(dyR);

            for (int wC = 0; wC < ${p};
                wC += ${u}) {
              float dyC = float(dyCCorner + wC) / ${a}.0;

              if (dyC < 0.0 || dyC >= ${e.outWidth}.0 ||
                  fract(dyC) > 0.0) {
                continue;
              }
              int idyC = int(dyC);

              float dyValue = getDy(batch, idyD, idyR, idyC, ch);

              dotProd += dyValue * avgMultiplier;
            }
          }
        }
        setOutput(dotProd);
      }
    `}}function az(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r}=e,i=r,{filterSize:a,strides:l,pad:c,dimRoundingMode:u}=s,h=[1,1,1],d=es(i.shape,a,l,h,c,u),p=new iz(d);return t.runWebGLProgram(p,[o],i.dtype)}const lz={kernelName:ju,backendName:"webgl",kernelFunc:az};function cz(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r}=e,i=r;qi([o,r],"avgPoolGrad");const{filterSize:a,strides:l,pad:c}=s,u=cn(i.shape,a,l,1,c),h=new rz(u);return t.runWebGLProgram(h,[o],i.dtype)}const uz={kernelName:Hu,backendName:"webgl",kernelFunc:cz};function hz(n){const{inputs:e,backend:t,attrs:s}=n,{a:o,b:r}=e,{transposeA:i,transposeB:a}=s;return Xa({a:o,b:r,transposeA:i,transposeB:a,backend:t})}const dz={kernelName:sl,backendName:"webgl",kernelFunc:hz};class pz{constructor(e,t,s,o,r,i){this.outputShape=[],this.variableNames=["x","mean","variance"],ge(e,t),ge(e,s);let a="0.0";o!=null&&(ge(e,o),this.variableNames.push("offset"),a="getOffsetAtOutCoords()");let l="1.0";r!=null&&(ge(e,r),this.variableNames.push("scale"),l="getScaleAtOutCoords()"),this.outputShape=e,this.userCode=`
      void main() {
        float x = getXAtOutCoords();
        float mean = getMeanAtOutCoords();
        float variance = getVarianceAtOutCoords();
        float offset = ${a};
        float scale = ${l};
        float inv = scale * inversesqrt(variance + float(${i}));
        setOutput(dot(vec3(x, -mean, offset), vec3(inv, inv, 1)));
      }
    `}}class fz{constructor(e,t,s,o,r,i){this.packedInputs=!0,this.packedOutput=!0,this.variableNames=["x","mean","variance"],ge(e,t),ge(e,s);let a="vec4(0.0)";o!=null&&(ge(e,o),this.variableNames.push("offset"),a="getOffsetAtOutCoords()");let l="vec4(1.0)";r!=null&&(ge(e,r),this.variableNames.push("scale"),l="getScaleAtOutCoords()"),this.outputShape=e,this.userCode=`
      void main() {
        vec4 offset = ${a};
        vec4 scale = ${l};

        vec4 x = getXAtOutCoords();
        vec4 mean = getMeanAtOutCoords();
        vec4 variance = getVarianceAtOutCoords();

        vec4 inv = scale * inversesqrt(variance + vec4(${i}));

        setOutput((x - mean) * inv + offset);
      }
    `}}const mz=({inputs:n,backend:e,attrs:t})=>{const{x:s,mean:o,variance:r,offset:i,scale:a}=n;k(o.shape.length===r.shape.length,()=>"Batch normalization gradient requires mean and variance to have equal ranks."),k(i==null||o.shape.length===i.shape.length,()=>"Batch normalization gradient requires mean and offset to have equal ranks."),k(a==null||o.shape.length===a.shape.length,()=>"Batch normalization gradient requires mean and scale to have equal ranks.");let{varianceEpsilon:l}=t;l==null&&(l=.001);const c=[s,o,r];let u=null;i!=null&&(u=i.shape,c.push(i));let h=null;a!=null&&(h=a.shape,c.push(a));const d=W().getBool("WEBGL_PACK_NORMALIZATION")?new fz(s.shape,o.shape,r.shape,u,h,l):new pz(s.shape,o.shape,r.shape,u,h,l);return e.runWebGLProgram(d,c,c[0].dtype)},gz={kernelName:ml,backendName:"webgl",kernelFunc:mz};class xz{constructor(e){this.variableNames=["source"],this.outputShape=e,this.rank=e.length;const t=_e(this.rank);this.customUniforms=[{name:"start",arrayIndex:this.rank,type:"int"}];const s=bz(this.rank);let o;const r=e.map((i,a)=>`sourceLoc.${Tu[a]} = start[${a}] + coords.${Tu[a]};`);o=`
        ${t} sourceLoc;
        ${t} coords = getOutputCoords();
        ${r.join(`
`)}
      `,this.userCode=`
      void main() {
        ${o}
        setOutput(getSource(${s}));
      }
    `}}const Tu=["x","y","z","w","u","v"];function bz(n){if(n===1)return"sourceLoc";if(n<=6)return Tu.slice(0,n).map(e=>"sourceLoc."+e).join(",");throw Error(`Slicing for rank ${n} is not yet supported`)}class yz{constructor(e){this.variableNames=["source"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=e,this.rank=e.length,this.customUniforms=[{name:"start",arrayIndex:this.rank,type:"int"}];const t=_e(this.rank),s=Rt("coords",this.rank),o=Rt("sourceLoc",this.rank),r=this.rank===1?"sourceLoc":`vec2(${o.slice(-2).join()})`,i=`getChannel(getSource(${o.join()}), ${r})`,a=`
      result.x = ${i};
      if (++${s[this.rank-1]} < ${e[this.rank-1]}) {
        ++${o[this.rank-1]};
        result.y = ${i};
        --${o[this.rank-1]};
      }
    `,l=this.rank===1?"":`
      --${s[this.rank-1]};
      if (++${s[this.rank-2]} < ${e[this.rank-2]}) {
        ++${o[this.rank-2]};
        result.z = ${i};
        if (++${s[this.rank-1]} < ${e[this.rank-1]}) {
          ++${o[this.rank-1]};
          result.w = ${i};
        }
      }
    `,c=this.rank<=4?`sourceLoc = coords +
            ${t}(${e.map((u,h)=>`start[${h}]`).join()});`:e.map((u,h)=>`${o[h]} = ${s[h]} + start[${h}];`).join(`
`);this.userCode=`
      void main() {
        ${t} coords = getOutputCoords();
        ${t} sourceLoc;
        ${c}
        vec4 result = vec4(0.);
        ${a}
        ${l}
        setOutput(result);
      }
    `}}function wz(n,e,t,s){const o=s.texData.get(n.dataId),r=s.makeTensorInfo(t,n.dtype),i=s.texData.get(r.dataId);Object.assign(i,o),i.refCount=1,i.shape=t,i.dtype=n.dtype;let a=mx(e,ce(n.shape));o.slice&&(a+=o.slice.flatOffset),i.slice={flatOffset:a,origDataId:o.slice&&o.slice.origDataId||n.dataId};const l=s.dataRefCount.get(i.slice.origDataId)||1;return s.dataRefCount.set(i.slice.origDataId,l+1),r}function tr(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{begin:r,size:i}=s,[a,l]=cd(o,r,i);if(dx(o,a,l),q(l)===0)return t.makeTensorInfo(l,o.dtype,[]);if(t.shouldExecuteOnCPU([o])||o.dtype==="string"){const h=t.texData.get(o.dataId),d=dP(h.values,a,l,o.shape,o.dtype);return t.makeTensorInfo(l,o.dtype,d)}const{isPacked:c}=t.texData.get(o.dataId),u=fx(o.shape,a,l);if(c||!u){const h=W().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new yz(l):new xz(l),d=[a];return t.runWebGLProgram(h,[o],o.dtype,d)}return t.uploadToGPU(o.dataId),wz(o,a,l,t)}const Cz={kernelName:Gl,backendName:"webgl",kernelFunc:tr};const $z=n=>{const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{blockShape:r,crops:i}=s;k(o.shape.length<=4,()=>"batchToSpaceND for rank > 4 with a WebGL backend not implemented yet");const a=r.reduce((b,w)=>b*w),l=Fi(o.shape,r,a),c=Oi(l.length,r.length),u=_i(o.shape,r,a),h=pd(i,r.length),d=fd(u,i,r.length),p=[],f=ne({inputs:{x:o},backend:t,attrs:{shape:l}}),m=At({inputs:{x:f},backend:t,attrs:{perm:c}}),g=ne({inputs:{x:m},backend:t,attrs:{shape:u}}),x=tr({inputs:{x:g},backend:t,attrs:{begin:h,size:d}});return p.push(f),p.push(m),p.push(g),p.forEach(b=>t.disposeIntermediateTensorInfo(b)),x},vz={kernelName:ol,backendName:"webgl",kernelFunc:$z};function Iz(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,weights:r}=e,{size:i}=s,a=t.readSync(o.dataId),l=t.readSync(r.dataId),c=ky(a,l,r.dtype,r.shape,i);return t.makeTensorInfo([i],r.dtype,c)}const kz={kernelName:qu,backendName:"webgl",kernelFunc:Iz};const Sz=`
  int r = int(a.r) & int(b.r);
  int g = int(a.g) & int(b.g);
  int rb = int(a.b) & int(b.b);
  int ra = int(a.a) & int(b.a);
  return vec4(r, g, rb, ra);
`,Nz=`
  return float(int(a.r) & int(b.r));
`;function Tz(n){const{inputs:e,backend:t}=n,{a:s,b:o}=e,r=W().getBool("WEBGL_PACK_BINARY_OPERATIONS"),i=W().getNumber("WEBGL_VERSION");if(t.shouldExecuteOnCPU([s,o])||i===1){const l=t.texData.get(s.dataId).values,c=t.texData.get(o.dataId).values,[u,h]=L3(s.shape,o.shape,l,c,s.dtype),d=t.makeTensorInfo(h,s.dtype),p=t.texData.get(d.dataId);return p.values=u,d}let a;return r?a=new Qo(Sz,s.shape,o.shape,!1):a=new ao(Nz,s.shape,o.shape),t.runWebGLProgram(a,[s,o],s.dtype)}const Ez={kernelName:Ku,backendName:"webgl",kernelFunc:Tz};function Rz(n){const{inputs:e,backend:t}=n,{s0:s,s1:o}=e,r=t.readSync(s.dataId),i=t.readSync(o.dataId),a=ge(Array.from(r),Array.from(i));return t.makeTensorInfo([a.length],"int32",Int32Array.from(a))}const Dz={kernelName:_m,backendName:"webgl",kernelFunc:Rz};const Az="return float(a != b);",By=Ct({opSnippet:Az,cpuKernelImpl:sP,dtype:"bool"}),Fz={kernelName:Al,backendName:"webgl",kernelFunc:By};function Xi(n){const{inputs:e,backend:t}=n,{input:s}=e,o=t.texData.get(s.dataId);return jt({inputs:{x:o.complexTensorInfos.real},backend:t})}const Oz={kernelName:yh,backendName:"webgl",kernelFunc:Xi};const _z="return float(int(x));";function Lz(n,e){const t=new Dn(n.shape,_z),s=e.runWebGLProgram(t,[n],"int32");return{dataId:s.dataId,shape:s.shape,dtype:s.dtype}}function Eu(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{dtype:r}=s;if(r==="complex64"){if(o.dtype==="complex64")return jt({inputs:{x:o},backend:t});const i=st(o.shape),a=Eu({inputs:{x:o},backend:t,attrs:{dtype:"float32"}}),l=As({inputs:{real:a,imag:i},backend:t});return i.dispose(),t.disposeIntermediateTensorInfo(a),l}if(o.dtype==="complex64"){const i=Xi({inputs:{input:o},backend:t}),a=Eu({inputs:{x:i},backend:t,attrs:{dtype:r}});return t.disposeIntermediateTensorInfo(i),a}if(!Rm(o.dtype,r)){const i=jt({inputs:{x:o},backend:t});return{dataId:i.dataId,shape:i.shape,dtype:r}}if(t.shouldExecuteOnCPU([o])){const i=t.texData.get(o.dataId).values,[a,l,c]=M3(i,o.shape,o.dtype,r);return t.makeTensorInfo(a,l,c)}if(r==="int32")return Lz(o,t);if(r==="bool"){const i=t.makeTensorInfo([],"bool",$t("bool",1)),l=By({inputs:{a:o,b:i},backend:t});return t.disposeIntermediateTensorInfo(i),l}throw new Error(`Error in Cast: failed to cast ${o.dtype} to ${r}`)}const Mz={kernelName:Pr,backendName:"webgl",kernelFunc:Eu};const im="return ceil(x);",Pz=Se({opSnippet:im,packedOpSnippet:im,cpuKernelImpl:P3}),Bz={kernelName:Br,backendName:"webgl",kernelFunc:Pz};class zz{constructor(e){this.variableNames=["A"],this.customUniforms=[{name:"minVal",type:"float"},{name:"maxVal",type:"float"}],this.outputShape=e,this.userCode=`

      void main() {
        float value = getAAtOutCoords();
        if (isnan(value)) {
          setOutput(value);
          return;
        }

        setOutput(clamp(value, minVal, maxVal));
      }
    `}}class Vz{constructor(e){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"minVal",type:"float"},{name:"maxVal",type:"float"}],this.outputShape=e,this.userCode=`
      void main() {
        vec4 value = getAAtOutCoords();

        if (any(isnan(value))) {
          setOutput(value);
          return;
        }

        setOutput(clamp(value, vec4(minVal), vec4(maxVal)));
      }
    `}}function Wz(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{clipValueMin:r,clipValueMax:i}=s;let a;W().getBool("WEBGL_PACK_CLIP")?a=new Vz(o.shape):a=new zz(o.shape);const l=[[r],[i]];return t.runWebGLProgram(a,[o],o.dtype,l)}const Uz={kernelName:zr,backendName:"webgl",kernelFunc:Wz};class Gz{constructor(e){this.variableNames=["real","imag"],this.outputShape=e,this.userCode=`
      void main() {
        float re = abs(getRealAtOutCoords());
        float im = abs(getImagAtOutCoords());
        float mx = max(re, im);

        // sadly the length function in glsl is not underflow-safe
        // (at least not on Intel GPUs). So the safe solution is
        // to ensure underflow-safety in all cases.
        setOutput(
          mx == 0.0 ? 0.0 : mx * length(vec2(1, min(re, im)/mx))
        );
      }
    `}}function am(n,e){return{dataId:e.dataId,dtype:e.dtype,shape:n.shape}}function Hz(n){const{inputs:e,backend:t}=n,{x:s}=e,o=t.texData.get(s.dataId),r=new Gz(s.shape),i=[am(s,o.complexTensorInfos.real),am(s,o.complexTensorInfos.imag)];return t.runWebGLProgram(r,i,i[0].dtype)}const jz={kernelName:rl,backendName:"webgl",kernelFunc:Hz};class qz{constructor(e){this.outputShape=[],this.outputShape=On(e,1),this.variableNames=e.map((i,a)=>`T${a}`);const t=new Array(e.length-1);t[0]=e[0][1];for(let i=1;i<t.length;i++)t[i]=t[i-1]+e[i][1];const s=[`if (yC < ${t[0]}) setOutput(getT0(yR, yC));`];for(let i=1;i<t.length;i++){const a=t[i-1];s.push(`else if (yC < ${t[i]}) setOutput(getT${i}(yR, yC-${a}));`)}const o=t.length,r=t[t.length-1];s.push(`else setOutput(getT${o}(yR, yC-${r}));`),this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int yR = coords.x;
        int yC = coords.y;

        ${s.join(`
        `)}
      }
    `}}class Kz{constructor(e,t){this.packedInputs=!0,this.packedOutput=!0,this.outputShape=[],this.outputShape=On(e,t);const s=this.outputShape,o=s.length,r=_e(o),i=Rt("coords",o),a=["x","y","z","w","u","v"].slice(0,o);this.variableNames=e.map((m,g)=>`T${g}`);const l=new Array(e.length-1);l[0]=e[0][t];for(let m=1;m<l.length;m++)l[m]=l[m-1]+e[m][t];const c=a[t],u=a.slice(-2),h=a.join();let d=`if (${c} < ${l[0]}) {
        return getChannel(
            getT0(${h}), vec2(${u.join()}));
        }`;for(let m=1;m<l.length;m++){const g=l[m-1];d+=`
        if (${c} < ${l[m]}  && ${c} >= ${l[m-1]}) {
          return getChannel(
            getT${m}(${ua(a,c,g)}),
            vec2(${ua(u,c,g)}));
        }`}const p=l.length,f=l[l.length-1];d+=`
        return getChannel(
          getT${p}(${ua(a,c,f)}),
          vec2(${ua(u,c,f)}));`,this.userCode=`
      float getValue(${a.map(m=>"int "+m)}) {
        ${d}
      }

      void main() {
        ${r} coords = getOutputCoords();
        vec4 result = vec4(getValue(${i}), 0., 0., 0.);

        ${i[o-1]} = ${i[o-1]} + 1;
        if (${i[o-1]} < ${s[o-1]}) {
          result.g = getValue(${i});
        }

        ${i[o-2]} = ${i[o-2]} + 1;
        if (${i[o-2]} < ${s[o-2]}) {
          result.a = getValue(${i});
        }

        ${i[o-1]} = ${i[o-1]} - 1;
        if (${i[o-2]} < ${s[o-2]} &&
            ${i[o-1]} < ${s[o-1]}) {
          result.b = getValue(${i});
        }
        setOutput(result);
      }
    `}}function ua(n,e,t){const s=n.indexOf(e);return n.map((r,i)=>i===s?`${r} - ${t}`:r).join()}function Ic(n){const{inputs:e,backend:t}=n,{input:s}=e,o=t.texData.get(s.dataId);return jt({inputs:{x:o.complexTensorInfos.imag},backend:t})}const Xz={kernelName:hh,backendName:"webgl",kernelFunc:Ic};function dr(n,e,t){const s=n[0].dtype;if(s==="complex64"){const p=n.map(b=>Xi({inputs:{input:b},backend:t})),f=n.map(b=>Ic({inputs:{input:b},backend:t})),m=dr(p,e,t),g=dr(f,e,t),x=As({inputs:{real:m,imag:g},backend:t});return p.forEach(b=>t.disposeIntermediateTensorInfo(b)),f.forEach(b=>t.disposeIntermediateTensorInfo(b)),t.disposeIntermediateTensorInfo(m),t.disposeIntermediateTensorInfo(g),x}let o=t.shouldExecuteOnCPU(n);if(s==="string"&&(o=!0),o){const p=n.map(y=>{const v=[-1,q(y.shape.slice(e))];return ne({inputs:{x:y},backend:t,attrs:{shape:v}})}),f=p.map(y=>({vals:t.readSync(y.dataId),shape:y.shape})),m=On(p.map(y=>y.shape),1),g=p[0].shape[0]===1,x=B3(f,m,s,g),b=On(n.map(y=>y.shape),e),w=t.makeTensorInfo(b,s,x);return p.forEach(y=>t.disposeIntermediateTensorInfo(y)),w}const r=n.filter(p=>q(p.shape)>0),i=W().getBool("WEBGL_PACK_ARRAY_OPERATIONS")&&r[0].shape.length>1;if(r.length===1){const p=i?new Dn(n[0].shape,ls):new hs(n[0].shape,ls);return t.runWebGLProgram(p,n,s)}const a=W().getNumber("WEBGL_MAX_TEXTURES_IN_SHADER");if(r.length>a){const p=[];for(let m=0;m<r.length;m+=a){const g=r.slice(m,m+a);p.push(dr(g,e,t))}const f=dr(p,e,t);for(const m of p)t.disposeIntermediateTensorInfo(m);return f}if(i){const p=new Kz(r.map(f=>f.shape),e);return t.runWebGLProgram(p,r,s)}const{tensors2D:l,outShape:c}=Yz(r,e,t),u=new qz(l.map(p=>p.shape)),h=t.runWebGLProgram(u,l,s);l.forEach(p=>t.disposeIntermediateTensorInfo(p));const d=ne({inputs:{x:h},attrs:{shape:c},backend:t});return t.disposeIntermediateTensorInfo(h),d}function Yz(n,e,t){const s=On(n.map(r=>r.shape),e);return{tensors2D:n.map(r=>ne({inputs:{x:r},attrs:{shape:[-1,q(r.shape.slice(e))]},backend:t})),outShape:s}}function zy(n){const{inputs:e,backend:t,attrs:s}=n,{axis:o}=s,r=Ce(o,e[0].shape)[0],i=e.map(c=>c.shape);ud(i,r);const a=On(e.map(c=>c.shape),r);if(q(a)===0)return t.makeTensorInfo(a,e[0].dtype,[]);const l=e.filter(c=>q(c.shape)>0);return l.length===1?jt({inputs:{x:l[0]},backend:t}):dr(l,r,t)}const Zz={kernelName:il,backendName:"webgl",kernelFunc:zy};class Vy{constructor(e,t=!1,s=null,o=!1,r=!1){this.variableNames=["x","W"],this.outputShape=e.outShape;const i=e.padInfo.top,a=e.padInfo.left,l=e.strideHeight,c=e.strideWidth,u=e.dilationHeight,h=e.dilationWidth,d=e.filterHeight,p=e.filterWidth,f=Math.floor(e.inChannels/4)*4,m=e.inChannels%4,g=e.dataFormat==="channelsLast",x=g?1:2,b=g?2:3,w=g?3:1;let y="",C="";s&&(o?y=`float activation(float a) {
          float b = getPreluActivationWeightsAtOutCoords();
          ${s}
        }`:r?y=`float activation(float a) {
          float b = getLeakyreluAlphaAtOutCoords();
          ${s}
        }`:y=`
          float activation(float x) {
            ${s}
          }
        `,C="result = activation(result);");const v=t?"result += getBiasAtOutCoords();":"";t&&this.variableNames.push("bias"),o&&this.variableNames.push("preluActivationWeights"),r&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
      ${y}

      const ivec2 strides = ivec2(${l}, ${c});
      const ivec2 pads = ivec2(${i}, ${a});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d2 = coords[${w}];

        ivec2 xRCCorner =
            ivec2(coords[${x}], coords[${b}]) * strides - pads;
        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        // Convolve x(?, ?, d1) with w(:, :, d1, d2) to get y(yR, yC, d2).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${d}; wR++) {
          int xR = xRCorner + wR * ${u};

          if (xR < 0 || xR >= ${e.inHeight}) {
            continue;
          }

          for (int wC = 0; wC < ${p}; wC++) {
            int xC = xCCorner + wC * ${h};

            if (xC < 0 || xC >= ${e.inWidth}) {
              continue;
            }

            for (int d1 = 0; d1 < ${f}; d1 += 4) {
              vec4 wValues = vec4(
                getW(wR, wC, d1, d2),
                getW(wR, wC, d1 + 1, d2),
                getW(wR, wC, d1 + 2, d2),
                getW(wR, wC, d1 + 3, d2)
              );

              if (${g}) {
                vec4 xValues = vec4(
                  getX(batch, xR, xC, d1),
                  getX(batch, xR, xC, d1 + 1),
                  getX(batch, xR, xC, d1 + 2),
                  getX(batch, xR, xC, d1 + 3)
                );
                dotProd += dot(xValues, wValues);
              } else {
                vec4 xValues = vec4(
                  getX(batch, d1, xR, xC),
                  getX(batch, d1 + 1, xR, xC),
                  getX(batch, d1 + 2, xR, xC),
                  getX(batch, d1 + 3, xR, xC)
                );
                dotProd += dot(xValues, wValues);
              }
            }

            if (${m===1}) {

              if (${g}) {
                dotProd +=
                    getX(batch, xR, xC, ${f}) *
                    getW(wR, wC, ${f}, d2);
              } else {
                dotProd +=
                    getX(batch, ${f}, xR, xC) *
                    getW(wR, wC, ${f}, d2);
              }

            } else if (${m===2}) {
              vec2 wValues = vec2(
                getW(wR, wC, ${f}, d2),
                getW(wR, wC, ${f} + 1, d2)
              );

              if (${g}) {
                vec2 xValues = vec2(
                  getX(batch, xR, xC, ${f}),
                  getX(batch, xR, xC, ${f} + 1)
                );
                dotProd += dot(xValues, wValues);
              } else {
                vec2 xValues = vec2(
                  getX(batch, ${f}, xR, xC),
                  getX(batch, ${f} + 1, xR, xC)
                );
                dotProd += dot(xValues, wValues);
              }

            } else if (${m===3}) {
              vec3 wValues = vec3(
                getW(wR, wC, ${f}, d2),
                getW(wR, wC, ${f} + 1, d2),
                getW(wR, wC, ${f} + 2, d2)
              );

              if (${g}) {
                vec3 xValues = vec3(
                  getX(batch, xR, xC, ${f}),
                  getX(batch, xR, xC, ${f} + 1),
                  getX(batch, xR, xC, ${f} + 2)
                );
                dotProd += dot(xValues, wValues);
              } else {
                vec3 xValues = vec3(
                  getX(batch, ${f}, xR, xC),
                  getX(batch, ${f} + 1, xR, xC),
                  getX(batch, ${f} + 2, xR, xC)
                );
                dotProd += dot(xValues, wValues);
              }

            }
          }
        }

        float result = dotProd;
        ${v}
        ${C}
        setOutput(result);
      }
    `}}class Jz{constructor(e){this.variableNames=["x","W"],this.outputShape=e.outShape;const t=e.padInfo.front,s=e.padInfo.top,o=e.padInfo.left,r=e.strideDepth,i=e.strideHeight,a=e.strideWidth,l=e.dilationDepth,c=e.dilationHeight,u=e.dilationWidth,h=e.filterDepth,d=e.filterHeight,p=e.filterWidth,f=Math.floor(e.inChannels/4)*4,m=e.inChannels%4;this.userCode=`
      const ivec3 strides = ivec3(${r}, ${i}, ${a});
      const ivec3 pads = ivec3(${t}, ${s}, ${o});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int d2 = coords.u;

        ivec3 xFRCCorner = ivec3(coords.y, coords.z, coords.w) * strides - pads;
        int xFCorner = xFRCCorner.x;
        int xRCorner = xFRCCorner.y;
        int xCCorner = xFRCCorner.z;

        // Convolve x(?, ?, ?, d1) with w(:, :, :, d1, d2) to get
        // y(yF, yR, yC, d2). ? = to be determined. : = across all
        // values in that axis.
        float dotProd = 0.0;
        for (int wF = 0; wF < ${h}; wF++) {
          int xF = xFCorner + wF * ${l};

          if (xF < 0 || xF >= ${e.inDepth}) {
            continue;
          }

          for (int wR = 0; wR < ${d}; wR++) {
            int xR = xRCorner + wR * ${c};

            if (xR < 0 || xR >= ${e.inHeight}) {
              continue;
            }

            for (int wC = 0; wC < ${p}; wC++) {
              int xC = xCCorner + wC * ${u};

              if (xC < 0 || xC >= ${e.inWidth}) {
                continue;
              }

              for (int d1 = 0; d1 < ${f}; d1 += 4) {
                vec4 xValues = vec4(
                  getX(batch, xF, xR, xC, d1),
                  getX(batch, xF, xR, xC, d1 + 1),
                  getX(batch, xF, xR, xC, d1 + 2),
                  getX(batch, xF, xR, xC, d1 + 3)
                );
                vec4 wValues = vec4(
                  getW(wF, wR, wC, d1, d2),
                  getW(wF, wR, wC, d1 + 1, d2),
                  getW(wF, wR, wC, d1 + 2, d2),
                  getW(wF, wR, wC, d1 + 3, d2)
                );

                dotProd += dot(xValues, wValues);
              }

              if (${m===1}) {
                dotProd +=
                  getX(batch, xF, xR, xC, ${f}) *
                  getW(wF, wR, wC, ${f}, d2);
              } else if (${m===2}) {
                vec2 xValues = vec2(
                  getX(batch, xF, xR, xC, ${f}),
                  getX(batch, xF, xR, xC, ${f} + 1)
                );
                vec2 wValues = vec2(
                  getW(wF, wR, wC, ${f}, d2),
                  getW(wF, wR, wC, ${f} + 1, d2)
                );
                dotProd += dot(xValues, wValues);
              } else if (${m===3}) {
                vec3 xValues = vec3(
                  getX(batch, xF, xR, xC, ${f}),
                  getX(batch, xF, xR, xC, ${f} + 1),
                  getX(batch, xF, xR, xC, ${f} + 2)
                );
                vec3 wValues = vec3(
                  getW(wF, wR, wC, ${f}, d2),
                  getW(wF, wR, wC, ${f} + 1, d2),
                  getW(wF, wR, wC, ${f} + 2, d2)
                );
                dotProd += dot(xValues, wValues);
              }
            }
          }
        }
        setOutput(dotProd);
      }
    `}}class Wy{constructor(e,t=!1,s=null,o=!1,r=!1){this.variableNames=["x","W"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"pads",type:"ivec2"},{name:"strides",type:"ivec2"},{name:"dilations",type:"ivec2"},{name:"inDims",type:"ivec2"}],this.outputShape=e.outShape,this.enableShapeUniforms=Nt(this.outputShape.length);const i=e.padInfo.left,a=e.strideWidth,l=e.dilationWidth,c=e.filterHeight,u=e.filterWidth,h=u;let d=`
       int xR; int xC; int xCOffset;
       vec4 wTexel; vec4 previous; vec4 final;`;for(let g=0;g<u;g++)d+=`
           vec4 xTexelC${g*2};
           int xTexelC${g*2}Ready;
           vec4 xTexelC${g*2+1};
           int xTexelC${g*2+1}Ready;
           vec4 xC${g};`;d+=`
     for (int r = 0; r < ${c}; r++) {
      for (int d1 = 0; d1 < ${e.inChannels}; d1 += 2) {
       `;for(let g=0;g<u;g++)d+=`
           xTexelC${g*2} = vec4(0.0);
           xTexelC${g*2}Ready = 0;
           xTexelC${g*2+1} = vec4(0.0);
           xTexelC${g*2+1}Ready = 0;
           xC${g} = vec4(0.0);`;d+=`
         xR = xRCorner + r * dilations[0];
         if (xR >=0 && xR < inDims[0]) {
       `;for(let g=0;g<(h+1)/2;g++){const x=g*2;if(d+=`
           xC = xCCorner + ${x*l};
           `,a===1){if(x<u&&(i%2===1?(d+=`
                 xCOffset = xC + 1;
                 if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xCOffset, d1);

                   // Need to manually clear unused channels in case
                   // we're reading from recycled texture.
                   if (xCOffset + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }
               `,l===1&&x>0?d+=`
                 xC${x} = vec4(xTexelC${x-2}.zw, xTexelC${x}.xy);
                 `:d+=`
                   xCOffset = xC + 1 - 2;

                   if (xCOffset >= 0 && xCOffset < inDims[1]) {
                     previous = getX(batch, xR, xCOffset, d1);

                     // Need to manually clear unused channels in case
                     // we're reading from recycled texture.
                     if (xCOffset + 1 >= inDims[1]) {
                       previous.zw = vec2(0.0);
                     }

                     xC${x} = vec4(previous.zw, xTexelC${x}.xy);
                   } else {
                     xC${x} = vec4(0.0, 0.0, xTexelC${x}.xy);
                   }
                   `):d+=`
                 if (xC >= 0 && xC < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xC, d1);
                   if (xC + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }

                 xC${x} = xTexelC${x};
                 `,x+1<u)){const b=i%2===0?Lu(l):l;l%2===0&&i%2===1||l%2!==0&&i%2!==1?(d+=`
                   xCOffset = xC + imod(pads[1], 2) + ${b};

                   if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x+1}Ready == 0) {
                     xTexelC${x+1} = getX(batch, xR, xCOffset, d1);

                     // Need to manually clear unused channels in case
                     // we're reading from recycled texture.
                     if (xCOffset + 1 >= inDims[1]) {
                       xTexelC${x+1}.zw = vec2(0.0);
                     }
                     xTexelC${x+1}Ready = 1;
                   }
                   `,l>1?d+=`
                     xCOffset -= 2;
                     if (xCOffset >= 0 && xCOffset < inDims[1]) {
                      previous = getX(batch, xR, xCOffset, d1);
                      xC${x+1} = vec4(previous.zw, xTexelC${x+1}.xy);
                     } else {
                      xC${x+1} = vec4(0.0, 0.0, xTexelC${x+1}.xy);
                     }
                     `:d+=`
                     xC${x+1} = vec4(xTexelC${x}.zw, xTexelC${x+1}.xy);
                     `):b===1?d+=`
                     xC${x+1} = xTexelC${x};
                     `:d+=`
                     xCOffset = xC + ${b};

                     if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x+1}Ready == 0) {
                       xTexelC${x+1} = getX(batch, xR, xCOffset, d1);
                       if (xCOffset + 1 >= inDims[1]) {
                         xTexelC${x+1}.zw = vec2(0.0);
                       }
                       xTexelC${x+1}Ready = 1;
                     }

                     xC${x+1} = xTexelC${x+1};
                     `}}else x<u&&(i%2===1?(d+=`
                 xCOffset = xC + 1 - strides[1];
                 if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xCOffset, d1);
                   // Need to manually clear unused channels in case
                   // we're reading from recycled texture.
                   if (xCOffset + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }

                 if(xC + 1 >= 0 && xC + 1 < inDims[1] && xTexelC${x+1}Ready == 0) {
                   xTexelC${x+1} = getX(batch, xR, xC + 1, d1);
                   // Need to manually clear unused channels in case
                   // we're reading from recycled texture.
                   if (xC + 2 >= inDims[1]) {
                     xTexelC${x+1}.zw = vec2(0.0);
                   }
                   xTexelC${x+1}Ready = 1;
                 }

                 xC${x} = vec4(xTexelC${x}.zw, xTexelC${x+1}.zw);
               `,x+1<u&&(d+=`
                   final = vec4(0.0);
                   xCOffset = xC + 1 + strides[1];
                   if(xCOffset >= 0 && xCOffset < inDims[1]) {
                     final = getX(batch, xR, xCOffset, d1);
                   }
                   xC${x+1} = vec4(xTexelC${x+1}.xy, final.xy);
                 `)):(d+=`
                 if(xC >= 0 && xC < inDims[1] && xTexelC${x}Ready == 0) {
                   xTexelC${x} = getX(batch, xR, xC, d1);
                   if (xC + 1 >= inDims[1]) {
                     xTexelC${x}.zw = vec2(0.0);
                   }
                   xTexelC${x}Ready = 1;
                 }

                 xCOffset = xC + strides[1];
                 if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${x+1}Ready == 0) {
                   xTexelC${x+1} = getX(batch, xR, xCOffset, d1);
                   if (xCOffset + 1 >= inDims[1]) {
                     xTexelC${x+1}.zw = vec2(0.);
                   }
                   xTexelC${x+1}Ready = 1;
                 }

                 xC${x} = vec4(
                   xTexelC${x}.xy, xTexelC${x+1}.xy);
               `,x+1<u&&(d+=`
                   xC${x+1} = vec4(xTexelC${x}.zw, xTexelC${x+1}.zw);
                 `)));x<u&&(d+=`
             wTexel = getW(r, ${x}, d1, d2);
             dotProd += xC${x}.xxzz * vec4(wTexel.xy, wTexel.xy);
             if(d1 + 1 < ${e.inChannels}) {
               dotProd += xC${x}.yyww * vec4(wTexel.zw, wTexel.zw);
             }
           `,x+1<u&&(d+=`
               wTexel = getW(r, ${x+1}, d1, d2);
               dotProd += xC${x+1}.xxzz * vec4(wTexel.xy, wTexel.xy);
               if(d1 + 1 < ${e.inChannels}) {
                 dotProd += xC${x+1}.yyww * vec4(wTexel.zw, wTexel.zw);
               }
             `))}d+=`
     }
   `,d+=`
     }
   `,d+=`
     }
   `;let p="",f="";s&&(o?p=`vec4 activation(vec4 a) {
           vec4 b = getPreluActivationWeightsAtOutCoords();
           ${s}
         }`:r?p=`vec4 activation(vec4 a) {
           vec4 b = getLeakyreluAlphaAtOutCoords();
           ${s}
         }`:p=`vec4 activation(vec4 x) {
           ${s}
         }`,f="result = activation(result);");const m=t?"result += getBiasAtOutCoords();":"";t&&this.variableNames.push("bias"),o&&this.variableNames.push("preluActivationWeights"),r&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
       ${p}

       void main() {
         ivec4 coords = getOutputCoords();
         int batch = coords.x;
         ivec2 xRCCorner = coords.yz * strides - pads;
         int d2 = coords.w;
         int xRCorner = xRCCorner.x;
         int xCCorner = xRCCorner.y;

         //intialize dotProd with a small epsilon seems to reduce GPU accuracy loss.
         vec4 dotProd = vec4(0.000000000000001);

         ${d}

         vec4 result = dotProd - vec4(0.000000000000001);
         ${m}
         ${f}
         setOutput(result);
       }
     `}}class Qz{constructor(e,t){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"inputShape",type:"ivec4"},{name:"pad",type:"ivec2"},{name:"stride",type:"ivec2"},{name:"dilation",type:"ivec2"},{name:"inChannels",type:"int"},{name:"itemsPerBlockRow",type:"int"},{name:"outWidth",type:"int"}],this.outputShape=e,this.enableShapeUniforms=Nt(this.outputShape.length);const{dataFormat:s}=t,o=Ft(),r=s==="channelsLast",i=r?1:2,a=r?2:3,l=this.enableShapeUniforms?"if(blockIndex < outShape[2] && pos < outShape[1]) {":`if(blockIndex < ${e[2]} && pos < ${e[1]}) {`;let c="";for(let u=0;u<=1;u++)for(let h=0;h<=1;h++)c+=`
          blockIndex = rc.z + ${h};
          pos = rc.y + ${u};

          ${l}
            offsetY = int(blockIndex / outWidth) * stride[0] - pad[0];
            d0 = offsetY + dilation[0] * (pos / itemsPerBlockRow);

            if(d0 < inputShape[${i}] && d0 >= 0) {
              // Use custom imod instead mod. On Intel GPU, mod may generate
              // unexpected value.
              // https://github.com/tensorflow/tfjs/issues/5447
              offsetX = imod(blockIndex, outWidth) * stride[1] - pad[1];
              d1 = offsetX + dilation[1] * (imod(pos, itemsPerBlockRow) /
                  inChannels);

              if(d1 < inputShape[${a}] && d1 >= 0) {

                ch = imod(pos, inChannels);

                if (${r}) {
                  innerDims = vec2(d1, ch);
                  result[${u*2+h}] = getChannel(
                    getA(rc.x, d0, int(innerDims.x),
                    int(innerDims.y)), innerDims);
                } else {
                  innerDims = vec2(d0, d1);
                  result[${u*2+h}] = getChannel(
                    getA(rc.x, ch, int(innerDims.x),
                    int(innerDims.y)), innerDims);
                }
              }
            }
          }
        `;this.userCode=`
      void main() {
        ivec3 rc = getOutputCoords();

        vec4 result = vec4(0);

        int blockIndex, pos, offsetY, d0, offsetX, d1, ch;
        vec2 innerDims;

        ${c}

        ${o.output} = result;
      }
    `}}function Ya(n,e){const t=n.length;return t>=3?e?[...n.slice(0,-3),n[t-3]*n[t-2],n[t-1]]:[...n.slice(0,-3),n[t-3],n[t-2]*n[t-1]]:!e&&t===1&&n[0]>1?[n[0],1]:null}function Uy({x:n,filter:e,convInfo:t,backend:s,bias:o=null,preluActivationWeights:r=null,leakyreluAlpha:i=0,activation:a=null}){const l=n.shape,c=s.texData.get(n.dataId),u=t.inChannels,h=l[0]*l[1]*l[2],d=t.outChannels,p=t.dataFormat==="channelsLast",f=!1,m=!1;let g;const x=[];if(r!=null){const y=Ya(r.shape,p);y!=null&&(r=ne({inputs:{x:r},backend:s,attrs:{shape:y}}),x.push(r))}if(o!=null){const y=Ya(o.shape,p);y!=null&&(o=ne({inputs:{x:o},backend:s,attrs:{shape:y}}),x.push(o))}if(!((h===1||d===1)&&u>_y)&&c.isPacked&&p&&c.texture!=null&&l[2]%2!==0&&Re(c.shape.slice(-3),l.slice(-3))){const y=l[0]*l[1]*(l[2]+1),C={dataId:n.dataId,shape:[1,y,t.inChannels],dtype:n.dtype},v=c.shape;c.shape=c.shape.slice(),c.shape[c.shape.length-2]++,k(Ka(c.shape,C.shape),()=>`packed reshape ${c.shape} to ${C.shape} isn't free`);const N=ne({inputs:{x:e},backend:s,attrs:{shape:[1,t.inChannels,t.outChannels]}});x.push(N);const T=Xa({a:C,b:N,backend:s,transposeA:f,transposeB:m,bias:o,activation:a,preluActivationWeights:r,leakyreluAlpha:i}),S=s.texData.get(T.dataId);k(S.isPacked,()=>"batchMatMul result is expected to be packed"),c.shape=v,S.shape=t.outShape,g=jt({inputs:{x:T},backend:s}),g.shape=t.outShape,x.push(T)}else{const y=t.outHeight*t.outWidth,C=ne({inputs:{x:n},backend:s,attrs:{shape:p?[t.batchSize,y,t.inChannels]:[t.batchSize,t.inChannels,y]}}),v=ne({inputs:{x:e},backend:s,attrs:{shape:[1,t.inChannels,t.outChannels]}}),N=Xa({a:p?C:v,b:p?v:C,transposeA:!p,transposeB:m,backend:s,bias:o,activation:a,preluActivationWeights:r,leakyreluAlpha:i});g=ne({inputs:{x:N},backend:s,attrs:{shape:t.outShape}}),x.push(C),x.push(v),x.push(N)}for(const y of x)s.disposeIntermediateTensorInfo(y);return g}function Gy({x:n,filter:e,convInfo:t,backend:s,bias:o=null,preluActivationWeights:r=null,leakyreluAlpha:i=0,activation:a=null}){const{filterWidth:l,filterHeight:c,inChannels:u,outWidth:h,outHeight:d,dataFormat:p}=t,f=p==="channelsLast",m=l*c*u,g=d*h,x=[t.batchSize,m,g],b=!0,w=!1,y=[];if(r!=null){const U=Ya(r.shape,f);U!=null&&(r=ne({inputs:{x:r},backend:s,attrs:{shape:U}}),y.push(r))}if(o!=null){const U=Ya(o.shape,f);U!=null&&(o=ne({inputs:{x:o},backend:s,attrs:{shape:U}}),y.push(o))}const C=ne({inputs:{x:e},backend:s,attrs:{shape:[1,m,q(e.shape)/m]}});y.push(C);const v=new Qz(x,t),N=[n.shape,[t.padInfo.top,t.padInfo.left],[t.strideHeight,t.strideWidth],[t.dilationHeight,t.dilationWidth],[t.inChannels],[t.filterWidth*t.inChannels],[t.outWidth]],T=s.runWebGLProgram(v,[n],"float32",N),S=ne({inputs:{x:T},backend:s,attrs:{shape:x}});y.push(T),y.push(S);const I=o!=null,$=r!=null,R=a==="leakyrelu",O=a?Nr(a,!0):null,P=new Oy(f?S.shape:C.shape,f?C.shape:S.shape,f?[t.batchSize,g,t.outChannels]:[t.batchSize,t.outChannels,g],b,w,I,O,$,R),M=f?[S,C]:[C,S];if(o&&M.push(o),$&&M.push(r),R){const U=s.makeTensorInfo([],"float32",vs(i,"float32"));M.push(U),y.push(U)}const z=s.runWebGLProgram(P,M,"float32"),H=ne({inputs:{x:z},backend:s,attrs:{shape:t.outShape}});y.push(z);for(const U of y)s.disposeIntermediateTensorInfo(U);return H}function e4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r}=e,{strides:i,pad:a,dataFormat:l,dilations:c,dimRoundingMode:u}=s,h=ts(l),d=yt(o.shape,r.shape,i,c,a,u,!1,h);let p;if(d.filterHeight===1&&d.filterWidth===1&&d.dilationHeight===1&&d.dilationWidth===1&&d.strideHeight===1&&d.strideWidth===1&&(d.padInfo.type==="SAME"||d.padInfo.type==="VALID"))p=Uy({x:o,filter:r,convInfo:d,backend:t});else if(d.strideWidth<=2&&h==="channelsLast"&&W().getBool("WEBGL_EXP_CONV")){const m=new Wy(d),g=[[d.padInfo.top,d.padInfo.left],[d.strideHeight,d.strideWidth],[d.dilationHeight,d.dilationWidth],[d.inHeight,d.inWidth]];p=t.runWebGLProgram(m,[o,r],"float32",g)}else if(W().getBool("WEBGL_CONV_IM2COL"))p=Gy({x:o,filter:r,convInfo:d,backend:t});else{const m=new Vy(d);p=t.runWebGLProgram(m,[o,r],"float32")}const f=ne({inputs:{x:p},backend:t,attrs:{shape:d.outShape}});return t.disposeIntermediateTensorInfo(p),f}const t4={kernelName:al,backendName:"webgl",kernelFunc:e4};class n4{constructor(e){this.variableNames=["x","dy"],this.outputShape=e.filterShape;const t=e.strideHeight,s=e.strideWidth,o=e.padInfo.top,r=e.padInfo.left,i=e.dataFormat==="channelsLast";this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int wR = coords.x;
        int wC = coords.y;
        int d1 = coords.z;
        int d2 = coords.w;

        // Convolve x(?, ?, d1) with dy(:, :, d2) to get dw(wR, wC, d1, d2).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;

        for (int b = 0; b < ${e.batchSize}; b++) {
          for (int yR = 0; yR < ${e.outHeight}; yR++) {
            int xR = wR + yR * ${t} - ${o};

            if (xR < 0 || xR >= ${e.inHeight}) {
              continue;
            }

            for (int yC = 0; yC < ${e.outWidth}; yC++) {
              int xC = wC + yC * ${s} - ${r};

              if (xC < 0 || xC >= ${e.inWidth}) {
                continue;
              }

              ${i?`float dyValue = getDy(b, yR, yC, d2);
              float xValue = getX(b, xR, xC, d1);
              dotProd += (xValue * dyValue);`:`float dyValue = getDy(b, d2, yR, yC);
              float xValue = getX(b, d1, xR, xC);
              dotProd += (xValue * dyValue);`}
            }
          }
        }
        setOutput(dotProd);
      }
    `}}class s4{constructor(e){this.variableNames=["dy","W"],this.outputShape=e.inShape;const t=e.filterHeight,s=e.filterWidth,o=e.strideHeight,r=e.strideWidth,i=e.dataFormat==="channelsLast",a=t-1-e.padInfo.top,l=s-1-e.padInfo.left,c=i?1:2,u=i?2:3,h=i?3:1;this.userCode=`
      const ivec2 pads = ivec2(${a}, ${l});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d1 = coords[${h}];

        ivec2 dyCorner = ivec2(coords[${c}], coords[${u}]) - pads;
        int dyRCorner = dyCorner.x;
        int dyCCorner = dyCorner.y;

        // Convolve dy(?, ?, d2) with w(:, :, d1, d2) to compute dx(xR, xC, d1).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${t}; wR++) {
          float dyR = float(dyRCorner + wR) / ${o}.0;

          if (dyR < 0.0 || dyR >= ${e.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          int wRPerm = ${t} - 1 - wR;

          for (int wC = 0; wC < ${s}; wC++) {
            float dyC = float(dyCCorner + wC) / ${r}.0;

            if (dyC < 0.0 || dyC >= ${e.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            int wCPerm = ${s} - 1 - wC;

            for (int d2 = 0; d2 < ${e.outChannels}; d2++) {

              if (${i}) {
                float xValue = getDy(batch, idyR, idyC, d2);
                float wValue = getW(wRPerm, wCPerm, d1, d2);
                dotProd += xValue * wValue;
              } else {
                float xValue = getDy(batch, d2, idyR, idyC);
                float wValue = getW(wRPerm, wCPerm, d1, d2);
                dotProd += xValue * wValue;
              }

            }
          }
        }
        setOutput(dotProd);
      }
    `}}class o4{constructor(e){this.variableNames=["x","dy"],this.outputShape=e.filterShape;const t=e.strideDepth,s=e.strideHeight,o=e.strideWidth,r=e.padInfo.front,i=e.padInfo.top,a=e.padInfo.left;this.userCode=`
      void main() {
        ivec5 coords = getOutputCoords();
        int wF = coords.x;
        int wR = coords.y;
        int wC = coords.z;
        int d1 = coords.w;
        int d2 = coords.u;

        float dotProd = 0.0;

        for (int b = 0; b < ${e.batchSize}; b++) {
          for (int yF = 0; yF < ${e.outDepth}; yF++) {
            int xF = wF + yF * ${t} - ${r};

            if (xF < 0 || xF >= ${e.inDepth}) {
              continue;
            }

            for (int yR = 0; yR < ${e.outHeight}; yR++) {
              int xR = wR + yR * ${s} - ${i};

              if (xR < 0 || xR >= ${e.inHeight}) {
                continue;
              }

              for (int yC = 0; yC < ${e.outWidth}; yC++) {
                int xC = wC + yC * ${o} - ${a};

                if (xC < 0 || xC >= ${e.inWidth}) {
                  continue;
                }

                float dyValue = getDy(b, yF, yR, yC, d2);
                float xValue = getX(b, xF, xR, xC, d1);
                dotProd += (xValue * dyValue);
              }
            }
          }
        }
        setOutput(dotProd);
      }
    `}}class r4{constructor(e){this.variableNames=["dy","W"],this.outputShape=e.inShape;const t=e.filterDepth,s=e.filterHeight,o=e.filterWidth,r=e.strideDepth,i=e.strideHeight,a=e.strideWidth,l=t-1-e.padInfo.front,c=s-1-e.padInfo.top,u=o-1-e.padInfo.left;this.userCode=`
      const ivec3 pads = ivec3(${l}, ${c}, ${u});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int d1 = coords.u;


        ivec3 dyCorner = ivec3(coords.y, coords.z, coords.w) - pads;
        int dyFCorner = dyCorner.x;
        int dyRCorner = dyCorner.y;
        int dyCCorner = dyCorner.z;

        float dotProd = 0.0;
        for (int wF = 0; wF < ${t}; wF++) {
          float dyF = float(dyFCorner + wF) / ${r}.0;

          if (dyF < 0.0 || dyF >= ${e.outDepth}.0 || fract(dyF) > 0.0) {
            continue;
          }
          int idyF = int(dyF);

          int wFPerm = ${t} - 1 - wF;

          for (int wR = 0; wR < ${s}; wR++) {
            float dyR = float(dyRCorner + wR) / ${i}.0;

            if (dyR < 0.0 || dyR >= ${e.outHeight}.0 ||
              fract(dyR) > 0.0) {
              continue;
            }
            int idyR = int(dyR);

            int wRPerm = ${s} - 1 - wR;

            for (int wC = 0; wC < ${o}; wC++) {
              float dyC = float(dyCCorner + wC) / ${a}.0;

              if (dyC < 0.0 || dyC >= ${e.outWidth}.0 ||
                  fract(dyC) > 0.0) {
                continue;
              }
              int idyC = int(dyC);

              int wCPerm = ${o} - 1 - wC;

              for (int d2 = 0; d2 < ${e.outChannels}; d2++) {
                float xValue = getDy(batch, idyF, idyR, idyC, d2);
                float wValue = getW(wFPerm, wRPerm, wCPerm, d1, d2);
                dotProd += xValue * wValue;
              }
            }
          }
        }
        setOutput(dotProd);
      }
    `}}function i4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,dy:r}=e,{strides:i,pad:a,dataFormat:l,dimRoundingMode:c,filterShape:u}=s,h=ts(l),d=yt(o.shape,u,i,1,a,c,!1,h),p=new n4(d);return t.runWebGLProgram(p,[o,r],"float32")}const a4={kernelName:Yu,backendName:"webgl",kernelFunc:i4};class l4{constructor(e){this.variableNames=["dy","W"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"strides",type:"vec2"}],this.outputShape=e.inShape,this.enableShapeUniforms=Nt(this.outputShape.length);const t=e.filterHeight,s=e.filterWidth,o=t-1-e.padInfo.top,r=s-1-e.padInfo.left;this.userCode=`
      const ivec2 pads = ivec2(${o}, ${r});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d1 = coords[3];

        ivec2 dyCorner = ivec2(coords[1], coords[2]) - pads;
        int dyRCorner = dyCorner.x;
        int dyCCorner = dyCorner.y;

        vec4 result = vec4(0.);
        for (int wR = 0; wR < ${t}; wR++) {
          float dyR = float(dyRCorner + wR) / strides[0];
          if (dyR < 0.0 || dyR >= ${e.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);
          int wRPerm = ${t} - 1 - wR;

          for (int wC = 0; wC < ${s}; wC++) {
            int wCPerm = ${s} - 1 - wC;

            float dyC = float(dyCCorner + wC) / strides[1];
            bool idyCVal = (dyC >= 0.0) && (dyC < ${e.outWidth}.0)
              && (fract(dyC) == 0.0);
            int idyC = int(dyC);

            float dyC2 = float(dyCCorner + wC + 1) / strides[1];
            bool idyCVal2 = (dyC2 >= 0.0) && (dyC2 < ${e.outWidth}.0)
              && (fract(dyC2) == 0.0);
            int idyC2 = int(dyC2);

            if (idyCVal && idyCVal2) {
              for (int d2 = 0; d2 < ${e.outChannels}; d2 += 2) {
                vec4 wValue = getW(wRPerm, wCPerm, d1, d2);
                vec4 dySample = getDy(batch, idyR, idyC, d2);
                vec4 dySample2 = (idyC / 2 == idyC2 / 2) ?
                  dySample : getDy(batch, idyR, idyC2, d2);

                vec2 dyValue = mod(float(idyC), 2.) == 0. ?
                  dySample.xy : dySample.zw;
                result.xy += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));

                dyValue = mod(float(idyC2), 2.) == 0. ?
                  dySample2.xy : dySample2.zw;
                result.zw += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));
              }
            } else if (idyCVal) {
              for (int d2 = 0; d2 < ${e.outChannels}; d2 += 2) {
                vec4 wValue = getW(wRPerm, wCPerm, d1, d2);
                vec4 dySample = getDy(batch, idyR, idyC, d2);
                vec2 dyValue = mod(float(idyC), 2.) == 0. ?
                  dySample.xy : dySample.zw;
                result.xy += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));
              }
            } else if (idyCVal2) {
              for (int d2 = 0; d2 < ${e.outChannels}; d2 += 2) {
                vec4 wValue = getW(wRPerm, wCPerm, d1, d2);
                vec4 dySample = getDy(batch, idyR, idyC2, d2);
                vec2 dyValue = mod(float(idyC2), 2.) == 0. ?
                  dySample.xy : dySample.zw;
                result.zw += vec2(dot(dyValue, wValue.xy),
                  dot(dyValue, wValue.zw));
              }
            }
          }
        }
        setOutput(result);
      }
    `}}function c4(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,filter:r}=e,{inputShape:i,strides:a,pad:l,dataFormat:c,dimRoundingMode:u}=s,h=ts(c),d=yt(i,r.shape,a,1,l,u,!1,h);if(W().getBool("WEBGL_PACK_CONV2DTRANSPOSE")&&h==="channelsLast"){const p=[[d.strideHeight,d.strideWidth]],f=new l4(d);return t.runWebGLProgram(f,[o,r],"float32",p)}else{const p=new s4(d);return t.runWebGLProgram(p,[o,r],"float32")}}const u4={kernelName:ll,backendName:"webgl",kernelFunc:c4};function h4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r}=e,{strides:i,pad:a,dilations:l}=s,c=ks(o.shape,r.shape,i,l,a),u=new Jz(c);return t.runWebGLProgram(u,[o,r],"float32")}const d4={kernelName:cl,backendName:"webgl",kernelFunc:h4};function p4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,dy:r}=e,{strides:i,pad:a,filterShape:l}=s,c=ks(o.shape,l,i,1,a),u=new o4(c);return t.runWebGLProgram(u,[o,r],"float32")}const f4={kernelName:Zu,backendName:"webgl",kernelFunc:p4};function m4(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,filter:r}=e,{pad:i,strides:a,inputShape:l}=s,c=ks(l,r.shape,a,1,i),u=new r4(c);return t.runWebGLProgram(u,[o,r],"float32")}const g4={kernelName:Ju,backendName:"webgl",kernelFunc:m4};const x4=er+`
  return cos(x);
`,b4=`
  vec4 result = cos(x);
  bvec4 isNaN = isnan(x);
  ${xo}
  return result;
`,y4=Se({opSnippet:x4,packedOpSnippet:b4}),w4={kernelName:Vr,backendName:"webgl",kernelFunc:y4};const C4=`
  float e2x = exp(-x);
  return (e2x + 1.0 / e2x) / 2.0;
`,$4=Se({opSnippet:C4}),v4={kernelName:Wr,backendName:"webgl",kernelFunc:$4};class I4{constructor(e,t,s,o,r){this.variableNames=["Image","Boxes","BoxInd"],this.outputShape=[];const[i,a,l,c]=e,[u]=t,[h,d]=s;this.outputShape=[u,h,d,c];const p=o==="bilinear"?1:0,[f,m]=[`${a-1}.0`,`${l-1}.0`],[g,x,b]=h>1?[`${(a-1)/(h-1)}`,"(y2-y1) * height_ratio",`y1*${f} + float(y)*(height_scale)`]:["0.0","0.0",`0.5 * (y1+y2) * ${f}`],[w,y,C]=d>1?[`${(l-1)/(d-1)}`,"(x2-x1) * width_ratio",`x1*${m} + float(x)*(width_scale)`]:["0.0","0.0",`0.5 * (x1+x2) * ${m}`];this.userCode=`
      const float height_ratio = float(${g});
      const float width_ratio = float(${w});
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int y = coords[1];
        int x = coords[2];
        int d = coords[3];

        // get box vals
        float y1 = getBoxes(b,0);
        float x1 = getBoxes(b,1);
        float y2 = getBoxes(b,2);
        float x2 = getBoxes(b,3);

        // get image in batch index
        int bInd = round(getBoxInd(b));
        if(bInd < 0 || bInd >= ${i}) {
          return;
        }

        float height_scale = ${x};
        float width_scale = ${y};

        float in_y = ${b};
        if( in_y < 0.0 || in_y > ${f} ) {
          setOutput(float(${r}));
          return;
        }
        float in_x = ${C};
        if( in_x < 0.0 || in_x > ${m} ) {
          setOutput(float(${r}));
          return;
        }

        vec2 sourceFracIndexCR = vec2(in_x,in_y);
        if(${p} == 1) {
          // Compute the four integer indices.
          ivec2 sourceFloorCR = ivec2(sourceFracIndexCR);
          ivec2 sourceCeilCR = ivec2(ceil(sourceFracIndexCR));

          float topLeft = getImage(b, sourceFloorCR.y, sourceFloorCR.x, d);
          float bottomLeft = getImage(b, sourceCeilCR.y, sourceFloorCR.x, d);
          float topRight = getImage(b, sourceFloorCR.y, sourceCeilCR.x, d);
          float bottomRight = getImage(b, sourceCeilCR.y, sourceCeilCR.x, d);

          vec2 fracCR = sourceFracIndexCR - vec2(sourceFloorCR);

          float top = topLeft + (topRight - topLeft) * fracCR.x;
          float bottom = bottomLeft + (bottomRight - bottomLeft) * fracCR.x;
          float newValue = top + (bottom - top) * fracCR.y;
          setOutput(newValue);
        } else {
          // Compute the coordinators of nearest neighbor point.
          ivec2 sourceNearestCR = ivec2(floor(
            sourceFracIndexCR + vec2(0.5,0.5)));
          float newValue = getImage(b, sourceNearestCR.y, sourceNearestCR.x, d);
          setOutput(newValue);
        }
      }
    `}}const k4=n=>{const{inputs:e,backend:t,attrs:s}=n,{image:o,boxes:r,boxInd:i}=e,{cropSize:a,method:l,extrapolationValue:c}=s,u=new I4(o.shape,r.shape,a,l,c);return t.runWebGLProgram(u,[o,r,i],"float32")},S4={kernelName:eh,backendName:"webgl",kernelFunc:k4};var Er;(function(n){n.Prod="*",n.Sum="+"})(Er||(Er={}));class lm{constructor(e,t,s,o){this.op=e,this.outputShape=t,this.variableNames=["x"],this.customUniforms=[{name:"index",type:"float"}];const r=this.outputShape.length,i=this.op===Er.Prod?"1.0":"0.0",a=s?i:`getX(${cm(r,"coords",this.op)})`,l=this.outputShape[this.outputShape.length-1];let c="",u="";s?(c=o?`end != ${l-1}`:"end != 0",u=o?"end + 1":"end - 1"):(c=o?`end + pow2 < ${l}`:"end >= pow2",u=o?"end + pow2":"end - pow2"),this.userCode=`
      void main() {
        ${_e(r)} coords = getOutputCoords();
        int end = ${um(r,"coords",this.op)};
        float val = ${a};
        int pow2 = int(pow(2.0, index));
        if (${c}) {
          int idx = ${u};
          ${um(r,"coords",this.op)} = idx;
          val ${this.op}= getX(${cm(r,"coords",this.op)});
        }
        setOutput(val);
      }
    `}}function cm(n,e,t){if(n===1)return`${e}`;if(n===2)return`${e}.x, ${e}.y`;if(n===3)return`${e}.x, ${e}.y, ${e}.z`;if(n===4)return`${e}.x, ${e}.y, ${e}.z, ${e}.w`;throw new Error(`Cumulative ${t} for rank ${n} is not yet supported`)}function um(n,e,t){if(n===1)return`${e}`;if(n===2)return`${e}.y`;if(n===3)return`${e}.z`;if(n===4)return`${e}.w`;throw new Error(`Cumulative ${t} for rank ${n} is not yet supported`)}function Hy(n,e,t,s,o,r){const i=e.shape.length,a=Ke([s],i);let l=e;a!=null&&(l=At({inputs:{x:e},backend:t,attrs:{perm:a}}));const c=Qe(1,i)[0];if(c!==i-1)throw new Error(`WebGL cumprod shader expects an inner-most axis=${e.shape.length-1} but got axis=${s}`);const u=l.shape[c];let h=jt({inputs:{x:l},backend:t});for(let d=0;d<=Math.ceil(Math.log2(u))-1;d++){const p=new lm(n,l.shape,!1,r),f=[[d]],m=h;h=t.runWebGLProgram(p,[h],h.dtype,f),t.disposeIntermediateTensorInfo(m)}if(o){const d=new lm(n,l.shape,o,r),p=h;h=t.runWebGLProgram(d,[h],h.dtype),t.disposeIntermediateTensorInfo(p)}if(a!=null){const d=Ss(a),p=At({inputs:{x:h},backend:t,attrs:{perm:d}});return t.disposeIntermediateTensorInfo(h),t.disposeIntermediateTensorInfo(l),p}return h}function N4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,exclusive:i,reverse:a}=s;return Hy(Er.Prod,o,t,r,i,a)}const T4={kernelName:Qu,backendName:"webgl",kernelFunc:N4};function E4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,exclusive:i,reverse:a}=s;return Hy(Er.Sum,o,t,r,i,a)}const R4={kernelName:ul,backendName:"webgl",kernelFunc:E4};function D4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,weights:r}=e,{size:i,binaryOutput:a}=s;if(o.shape.length===1){const l=t.readSync(o.dataId),c=t.readSync(r.dataId),u=ky(l,c,r.dtype,r.shape,i);return t.makeTensorInfo([i],r.dtype,u)}else if(o.shape.length===2){const l=t.bufferSync(o),c=t.bufferSync(r),u=_3(l,c,i,a);return t.makeTensorInfo(u.shape,r.dtype,u.values)}throw new Error(`Error in denseBincount: input must be at most rank 2, but got rank${o.shape.length}.`)}const A4={kernelName:th,backendName:"webgl",kernelFunc:D4};class F4{constructor(e,t,s){this.variableNames=["x"],this.outputShape=[],this.outputShape=e,this.blockSize=t,this.dataFormat=s,this.userCode=`
    void main() {
      ivec4 coords = getOutputCoords();
      int b = coords[0];
      int h = ${this.getHeightCoordString()};
      int w = ${this.getWidthCoordString()};
      int d = ${this.getDepthCoordString()};

      int in_h = h / ${t};
      int offset_h = imod(h, ${t});
      int in_w = w / ${t};
      int offset_w = imod(w, ${t});
      int offset_d = (offset_h * ${t} + offset_w) *
        ${this.getOutputDepthSize()};
      int in_d = d + offset_d;

      float result = ${this.getInputSamplingString()};
      setOutput(result);
    }
  `}getHeightCoordString(){return this.dataFormat==="NHWC"?"coords[1]":"coords[2]"}getWidthCoordString(){return this.dataFormat==="NHWC"?"coords[2]":"coords[3]"}getDepthCoordString(){return this.dataFormat==="NHWC"?"coords[3]":"coords[1]"}getOutputDepthSize(){return this.dataFormat==="NHWC"?this.outputShape[3]:this.outputShape[1]}getInputSamplingString(){return this.dataFormat==="NHWC"?"getX(b, in_h, in_w, in_d)":"getX(b, in_d, in_h, in_w)"}}function O4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{blockSize:r,dataFormat:i}=s,a=o.shape[0],l=i==="NHWC"?o.shape[1]:o.shape[2],c=i==="NHWC"?o.shape[2]:o.shape[3],u=i==="NHWC"?o.shape[3]:o.shape[1],h=l*r,d=c*r,p=u/(r*r),f=i==="NHWC"?[a,h,d,p]:[a,p,h,d],m=new F4(f,r,i);return t.runWebGLProgram(m,[o],o.dtype)}const _4={kernelName:nh,backendName:"webgl",kernelFunc:O4};class jy{constructor(e,t=!1,s=null,o=!1,r=!1){this.variableNames=["x","W"],this.customUniforms=[{name:"pads",type:"ivec2"},{name:"strides",type:"ivec2"},{name:"dilations",type:"ivec2"},{name:"inDims",type:"ivec2"}],this.outputShape=e.outShape,this.enableShapeUniforms=Nt(this.outputShape.length);const i=e.filterHeight,a=e.filterWidth,l=e.outChannels/e.inChannels;let c="",u="";s&&(o?c=`float activation(float a) {
          float b = getPreluActivationWeightsAtOutCoords();
          ${s}
        }`:r?c=`float activation(float a) {
          float b = getLeakyreluAlphaAtOutCoords();
          ${s}
        }`:c=`
          float activation(float x) {
            ${s}
          }
        `,u="result = activation(result);");const h=t?"result += getBiasAtOutCoords();":"";t&&this.variableNames.push("bias"),o&&this.variableNames.push("preluActivationWeights"),r&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
      ${c}

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords.x;
        ivec2 xRCCorner = coords.yz * strides - pads;
        int d2 = coords.w;
        int d1 = d2 / ${l};
        int q = d2 - d1 * ${l};

        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        // Convolve x(?, ?, d1) with w(:, :, d1, q) to get y(yR, yC, d2).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        // TO DO(dsmilkov): Flatten the two for loops and vec4 the operations.
        for (int wR = 0; wR < ${i}; wR++) {
          int xR = xRCorner + wR * dilations[0];

          if (xR < 0 || xR >= inDims[0]) {
            continue;
          }

          for (int wC = 0; wC < ${a}; wC++) {
            int xC = xCCorner + wC * dilations[1];

            if (xC < 0 || xC >= inDims[1]) {
              continue;
            }

            float xVal = getX(batch, xR, xC, d1);
            float wVal = getW(wR, wC, d1, q);
            dotProd += xVal * wVal;
          }
        }

        float result = dotProd;
        ${h}
        ${u}
        setOutput(result);
      }
    `}}class qy{constructor(e,t=!1,s=null,o=!1,r=!1){this.variableNames=["x","W"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"pads",type:"ivec2"},{name:"strides",type:"ivec2"},{name:"dilations",type:"ivec2"},{name:"inDims",type:"ivec2"}],this.outputShape=e.outShape,this.enableShapeUniforms=Nt(this.outputShape.length);const i=e.outChannels/e.inChannels,a=e.padInfo.left,l=e.strideWidth,c=e.dilationWidth,u=e.filterHeight,h=e.filterWidth,d=h;let p=`
      int xR; int xC; int xCOffset;
      vec4 wTexel; vec4 previous; vec4 final;`;for(let x=0;x<h;x++)p+=`
          vec4 xTexelC${x*2};
          int xTexelC${x*2}Ready;
          vec4 xTexelC${x*2+1};
          int xTexelC${x*2+1}Ready;
          vec4 xC${x};`;p+=`
    for (int r = 0; r < ${u}; r++) {
      `;for(let x=0;x<h;x++)p+=`
          xTexelC${x*2} = vec4(0.0);
          xTexelC${x*2}Ready = 0;
          xTexelC${x*2+1} = vec4(0.0);
          xTexelC${x*2+1}Ready = 0;
          xC${x} = vec4(0.0);`;p+=`
        xR = xRCorner + r * dilations[0];
        if (xR >=0 && xR < inDims[0]) {
      `;for(let x=0;x<(d+1)/2;x++){const b=x*2;if(p+=`
          xC = xCCorner + ${b*c};
          `,l===1){if(b<h&&(a%2===1?(p+=`
                xCOffset = xC + 1;
                if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xCOffset, d1);

                  // Need to manually clear unused channels in case
                  // we're reading from recycled texture.
                  if (xCOffset + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }
              `,c===1&&b>0?p+=`
                xC${b} = vec4(xTexelC${b-2}.zw, xTexelC${b}.xy);
                `:p+=`
                  xCOffset = xC + 1 - 2;

                  if (xCOffset >= 0 && xCOffset < inDims[1]) {
                    previous = getX(batch, xR, xCOffset, d1);

                    // Need to manually clear unused channels in case
                    // we're reading from recycled texture.
                    if (xCOffset + 1 >= inDims[1]) {
                      previous.zw = vec2(0.0);
                    }

                    xC${b} = vec4(previous.zw, xTexelC${b}.xy);
                  } else {
                    xC${b} = vec4(0.0, 0.0, xTexelC${b}.xy);
                  }
                  `):p+=`
                if (xC >= 0 && xC < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xC, d1);
                  if (xC + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }

                xC${b} = xTexelC${b};
                `,b+1<h)){const w=a%2===0?Lu(c):c;c%2===0&&a%2===1||c%2!==0&&a%2!==1?(p+=`
                  xCOffset = xC + imod(pads[1], 2) + ${w};

                  if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b+1}Ready == 0) {
                    xTexelC${b+1} = getX(batch, xR, xCOffset, d1);

                    // Need to manually clear unused channels in case
                    // we're reading from recycled texture.
                    if (xCOffset + 1 >= inDims[1]) {
                      xTexelC${b+1}.zw = vec2(0.0);
                    }
                    xTexelC${b+1}Ready = 1;
                  }
                  `,c>1?p+=`
                    xCOffset -= 2;
                    if (xCOffset >= 0 && xCOffset < inDims[1]) {
                     previous = getX(batch, xR, xCOffset, d1);
                     xC${b+1} = vec4(previous.zw, xTexelC${b+1}.xy);
                    } else {
                     xC${b+1} = vec4(0.0, 0.0, xTexelC${b+1}.xy);
                    }
                    `:p+=`
                    xC${b+1} = vec4(xTexelC${b}.zw, xTexelC${b+1}.xy);
                    `):w===1?p+=`
                    xC${b+1} = xTexelC${b};
                    `:p+=`
                    xCOffset = xC + ${w};

                    if (xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b+1}Ready == 0) {
                      xTexelC${b+1} = getX(batch, xR, xCOffset, d1);
                      if (xCOffset + 1 >= inDims[1]) {
                        xTexelC${b+1}.zw = vec2(0.0);
                      }
                      xTexelC${b+1}Ready = 1;
                    }

                    xC${b+1} = xTexelC${b+1};
                    `}}else b<h&&(a%2===1?(p+=`
                xCOffset = xC + 1 - strides[1];
                if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xCOffset, d1);
                  // Need to manually clear unused channels in case
                  // we're reading from recycled texture.
                  if (xCOffset + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }

                if(xC + 1 >= 0 && xC + 1 < inDims[1] && xTexelC${b+1}Ready == 0) {
                  xTexelC${b+1} = getX(batch, xR, xC + 1, d1);
                  // Need to manually clear unused channels in case
                  // we're reading from recycled texture.
                  if (xC + 2 >= inDims[1]) {
                    xTexelC${b+1}.zw = vec2(0.0);
                  }
                  xTexelC${b+1}Ready = 1;
                }

                xC${b} = vec4(xTexelC${b}.zw, xTexelC${b+1}.zw);
              `,b+1<h&&(p+=`
                  final = vec4(0.0);
                  xCOffset = xC + 1 + strides[1];
                  if(xCOffset >= 0 && xCOffset < inDims[1]) {
                    final = getX(batch, xR, xCOffset, d1);
                  }
                  xC${b+1} = vec4(xTexelC${b+1}.xy, final.xy);
                `)):(p+=`
                if(xC >= 0 && xC < inDims[1] && xTexelC${b}Ready == 0) {
                  xTexelC${b} = getX(batch, xR, xC, d1);
                  if (xC + 1 >= inDims[1]) {
                    xTexelC${b}.zw = vec2(0.0);
                  }
                  xTexelC${b}Ready = 1;
                }

                xCOffset = xC + strides[1];
                if(xCOffset >= 0 && xCOffset < inDims[1] && xTexelC${b+1}Ready == 0) {
                  xTexelC${b+1} = getX(batch, xR, xCOffset, d1);
                  if (xCOffset + 1 >= inDims[1]) {
                    xTexelC${b+1}.zw = vec2(0.);
                  }
                  xTexelC${b+1}Ready = 1;
                }

                xC${b} = vec4(
                  xTexelC${b}.xy, xTexelC${b+1}.xy);
              `,b+1<h&&(p+=`
                  xC${b+1} = vec4(xTexelC${b}.zw, xTexelC${b+1}.zw);
                `)));b<h&&(p+=`
            wTexel = getW(r, ${b}, d1, q);
            dotProd += xC${b} * vec4(wTexel.xz, wTexel.xz);
          `,b+1<h&&(p+=`
              wTexel = getW(r, ${b+1}, d1, q);
              dotProd += xC${b+1} * vec4(wTexel.xz, wTexel.xz);
            `))}p+=`
    }
  `,p+=`
      }
    `;let f="",m="";s&&(o?f=`vec4 activation(vec4 a) {
          vec4 b = getPreluActivationWeightsAtOutCoords();
          ${s}
        }`:r?f=`vec4 activation(vec4 a) {
          vec4 b = getLeakyreluAlphaAtOutCoords();
          ${s}
        }`:f=`vec4 activation(vec4 x) {
          ${s}
        }`,m="result = activation(result);");const g=t?"result += getBiasAtOutCoords();":"";t&&this.variableNames.push("bias"),o&&this.variableNames.push("preluActivationWeights"),r&&this.variableNames.push("leakyreluAlpha"),this.userCode=`
      ${f}

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords.x;
        ivec2 xRCCorner = coords.yz * strides - pads;
        int d2 = coords.w;
        int d1 = d2 / ${i};
        int q = d2 - d1 * ${i};
        int xRCorner = xRCCorner.x;
        int xCCorner = xRCCorner.y;

        //intialize dotProd with a small epsilon seems to reduce GPU accuracy loss.
        vec4 dotProd = vec4(0.000000000000001);

        ${p}

        vec4 result = dotProd - vec4(0.000000000000001);
        ${g}
        ${m}
        setOutput(result);
      }
    `}}function L4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r}=e,{strides:i,pad:a,dilations:l,dimRoundingMode:c}=s;let u=l;u==null&&(u=[1,1]),k(kt(i,u),()=>`Error in depthwiseConv2d: Either strides or dilations must be 1. Got strides ${i} and dilations '${u}'`);const h=yt(o.shape,r.shape,i,u,a,c,!0);let d;W().getBool("WEBGL_PACK_DEPTHWISECONV")&&h.strideWidth<=2&&h.outChannels/h.inChannels===1?d=new qy(h):d=new jy(h);const p=[[h.padInfo.top,h.padInfo.left],[h.strideHeight,h.strideWidth],[h.dilationHeight,h.dilationWidth],[h.inHeight,h.inWidth]];return t.runWebGLProgram(d,[o,r],"float32",p)}const M4={kernelName:hl,backendName:"webgl",kernelFunc:L4};class P4{constructor(e){this.variableNames=["x","dy"],this.outputShape=e.filterShape;const t=e.strideHeight,s=e.strideWidth,o=e.padInfo.top,r=e.padInfo.left,i=e.outChannels/e.inChannels;this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int wR = coords.x;
        int wC = coords.y;
        int d1 = coords.z;
        int dm = coords.w;
        int d2 = d1 * ${i} + dm;

        float dotProd = 0.0;

        // TO DO: Vec4 over the batch size
        for (int b = 0; b < ${e.batchSize}; b++) {
          for (int yR = 0; yR < ${e.outHeight}; yR++) {
            int xR = wR + yR * ${t} - ${o};

            if (xR < 0 || xR >= ${e.inHeight}) {
              continue;
            }

            for (int yC = 0; yC < ${e.outWidth}; yC++) {
              int xC = wC + yC * ${s} - ${r};

              if (xC < 0 || xC >= ${e.inWidth}) {
                continue;
              }

              float dyValue = getDy(b, yR, yC, d2);
              float xValue = getX(b, xR, xC, d1);
              dotProd += (xValue * dyValue);
            }
          }
        }
        setOutput(dotProd);
      }
    `}}class B4{constructor(e){this.variableNames=["dy","W"],this.outputShape=e.inShape;const t=e.filterHeight,s=e.filterWidth,o=e.strideHeight,r=e.strideWidth,i=t-1-e.padInfo.top,a=s-1-e.padInfo.left,l=e.outChannels/e.inChannels;this.userCode=`
      const ivec2 pads = ivec2(${i}, ${a});

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords[0];
        int d1 = coords[3];
        ivec2 dyCorner = coords.yz - pads;
        int dyRCorner = dyCorner.x;
        int dyCCorner = dyCorner.y;

        float dotProd = 0.0;

        for (int wR = 0; wR < ${t}; wR++) {
          float dyR = float(dyRCorner + wR) / ${o}.0;

          if (dyR < 0.0 || dyR >= ${e.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          int wRPerm = ${t} - 1 - wR;

          for (int wC = 0; wC < ${s}; wC++) {
            float dyC = float(dyCCorner + wC) / ${r}.0;

            if (dyC < 0.0 || dyC >= ${e.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            int wCPerm = ${s} - 1 - wC;

            // TO DO: Vec4 over the channelMul
            for (int dm = 0; dm < ${l}; dm++) {
              int d2 = d1 * ${l} + dm;
              float xValue = getDy(batch, idyR, idyC, d2);
              float wValue = getW(wRPerm, wCPerm, d1, dm);
              dotProd += xValue * wValue;
            }
          }
        }
        setOutput(dotProd);
      }
    `}}function z4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,dy:r}=e,{strides:i,dilations:a,pad:l,dimRoundingMode:c,filterShape:u}=s,h=yt(o.shape,u,i,a,l,c,!0),d=new P4(h);return t.runWebGLProgram(d,[o,r],"float32")}const V4={kernelName:sh,backendName:"webgl",kernelFunc:z4};function W4(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,filter:r}=e,{strides:i,dilations:a,pad:l,dimRoundingMode:c,inputShape:u}=s,h=yt(u,r.shape,i,a,l,c,!0),d=new B4(h);return t.runWebGLProgram(d,[o,r],"float32")}const U4={kernelName:oh,backendName:"webgl",kernelFunc:W4};class G4{constructor(e){this.variableNames=["X"],this.outputShape=[e,e],this.userCode=`
      void main() {
          ivec2 coords = getOutputCoords();
          float val = coords[0] == coords[1] ? getX(coords[0]) : 0.0;
          setOutput(val);
      }
    `}}function H4(n){const{inputs:e,backend:t}=n,{x:s}=e,o=[...s.shape,...s.shape],r=q(s.shape),i=ne({inputs:{x:s},backend:t,attrs:{shape:[r]}}),a=new G4(r),l=t.runWebGLProgram(a,[i],i.dtype),c=ne({inputs:{x:l},backend:t,attrs:{shape:o}});return t.disposeIntermediateTensorInfo(i),t.disposeIntermediateTensorInfo(l),c}const j4={kernelName:Lm,backendName:"webgl",kernelFunc:H4};class q4{constructor(e){this.variableNames=["x","W"],this.outputShape=e.outShape;const{inHeight:t,inWidth:s,padInfo:o,strideHeight:r,strideWidth:i,filterHeight:a,filterWidth:l,dilationHeight:c,dilationWidth:u}=e,{top:h,left:d}=o;this.userCode=`
      const ivec2 strides = ivec2(${r}, ${i});
      const ivec2 pads = ivec2(${h}, ${d});
      const float neg_infinity = -3.4e38;

      void main() {
        ivec4 coords = getOutputCoords();
        int batch = coords.x;
        int d1 = coords.w;
        ivec2 outTopLeftCorner =
            coords.yz * strides - pads;
        int hBeg = outTopLeftCorner.x;
        int wBeg = outTopLeftCorner.y;

        float curVal = neg_infinity;
        for (int h = 0; h < ${a}; h++) {
          int hIn = hBeg + h * ${c};

          if (hIn >= 0 && hIn < ${t}) {
            for (int w = 0; w < ${l}; w++) {
              int wIn = wBeg + w * ${u};

              if (wIn >= 0 && wIn < ${s}) {
                float xVal = getX(batch, hIn, wIn, d1);
                float wVal = getW(h, w, d1);

                float val = xVal + wVal;
                if (val > curVal) {
                  curVal = val;
                }
              }
            }
          }
        }

        float result = curVal;
        setOutput(result);
      }
    `}}function K4(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r}=e,{strides:i,pad:a,dilations:l}=s,c=Ti(o.shape,r.shape,i,a,"NHWC",l);let u;const h=new q4(c);u=t.runWebGLProgram(h,[o,r],"float32");const d=ne({inputs:{x:u},backend:t,attrs:{shape:c.outShape}});return t.disposeIntermediateTensorInfo(u),d}const X4={kernelName:dl,backendName:"webgl",kernelFunc:K4};function Y4(n){const{inputs:e,backend:t,attrs:s}=n,{equation:o}=s,r=e,{allDims:i,summedDims:a,idDims:l}=$d(o,r.length);Id(i.length,l,r);const{path:c,steps:u}=kd(a,l),h=u.length;let d=null,p=i.length;const f=[];for(let m=0;m<h;++m){for(const g of u[m]){const{permutationIndices:x,expandDims:b}=vd(p,l[g]);let w;Sd(x)?w=r[g]:(w=At({inputs:{x:r[g]},backend:t,attrs:{perm:x}}),f.push(w));const y=w.shape.slice();for(let C=0;C<b.length;++C)y.splice(b[C],0,1);Re(w.shape,y)||(w=ne({inputs:{x:w},backend:t,attrs:{shape:y}}),f.push(w)),d===null?d=w:(d=bp({inputs:{a:w,b:d},backend:t}),f.push(d))}m<h-1&&(c[m]>=0&&(d=vc({inputs:{x:d},backend:t,attrs:{axis:c[m]-(i.length-p),keepDims:!1}}),f.push(d)),p--)}for(const m of f)m!==d&&t.disposeIntermediateTensorInfo(m);return d}const Z4={kernelName:rh,backendName:"webgl",kernelFunc:Y4};const J4="return (x >= 0.0) ? x : (exp(x) - 1.0);",Q4=`
  vec4 result;

  result.r = (x.r >= 0.0) ? x.r : (exp(x.r) - 1.0);
  result.g = (x.g >= 0.0) ? x.g : (exp(x.g) - 1.0);
  result.b = (x.b >= 0.0) ? x.b : (exp(x.b) - 1.0);
  result.a = (x.a >= 0.0) ? x.a : (exp(x.a) - 1.0);

  return result;
`,eV=Se({opSnippet:J4,packedOpSnippet:Q4}),tV={kernelName:Gr,backendName:"webgl",kernelFunc:eV};const nV="return (b >= 0.0) ? a : a * (b + 1.0);",sV=`
  vec4 bGTEZero = vec4(greaterThanEqual(b, vec4(0.)));
  return (bGTEZero * a) + ((vec4(1.0) - bGTEZero) * (a * (b + vec4(1.0))));
`,oV=n=>{const{inputs:e,backend:t}=n,{dy:s,y:o}=e,r=W().getBool("WEBGL_PACK_BINARY_OPERATIONS")?new Qo(sV,s.shape,o.shape):new ao(nV,s.shape,o.shape);return t.runWebGLProgram(r,[s,o],s.dtype)},rV={kernelName:ih,backendName:"webgl",kernelFunc:oV};const iV=`
  return vec4(equal(a, b));
`,aV="return float(a == b);",lV=Ct({opSnippet:aV,packedOpSnippet:iV,dtype:"bool",cpuKernelImpl:z3}),cV={kernelName:pl,backendName:"webgl",kernelFunc:lV};const uV=`
  // Error function is calculated approximately with elementary function.
  // See "Handbook of Mathematical Functions with Formulas,
  // Graphs, and Mathematical Tables", Abramowitz and Stegun.
  float p = ${md};
  float a1 = ${gd};
  float a2 = ${xd};
  float a3 = ${bd};
  float a4 = ${yd};
  float a5 = ${wd};

  float sign = sign(x);
  x = abs(x);
  float t = 1.0 / (1.0 + p * x);
  return sign * (1.0 - (((((a5*t + a4)*t) + a3)*t + a2)*t + a1)*t*exp(-x*x));
`,hV=Se({opSnippet:uV}),dV={kernelName:Hr,backendName:"webgl",kernelFunc:hV};const pV=er+`
  return exp(x);
`,fV=`
  vec4 result = exp(x);
  bvec4 isNaN = isnan(x);
  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,Ky=Se({opSnippet:pV,packedOpSnippet:fV,cpuKernelImpl:V3,dtype:"float32"}),mV={kernelName:jr,backendName:"webgl",kernelFunc:Ky};function Ru(n){const{inputs:e,attrs:t,backend:s}=n,{dim:o}=t,{input:r}=e,i=r.shape.length,a=r.shape.slice();let l=o;return o<0&&(k(-(i+1)<=o,()=>`Axis must be in the interval [${-(i+1)}, ${i}]`),l=i+o+1),a.splice(l,0,1),ne({inputs:{x:r},backend:s,attrs:{shape:a}})}const gV={kernelName:fl,backendName:"webgl",kernelFunc:Ru};const hm="return exp(x) - 1.0;",xV=Se({opSnippet:hm,packedOpSnippet:hm,cpuKernelImpl:W3}),bV={kernelName:qr,backendName:"webgl",kernelFunc:xV};class dm{constructor(e,t,s){this.variableNames=["real","imag"];const o=t[1];this.outputShape=t;const r=s?`2.0 * ${Math.PI}`:`-2.0 * ${Math.PI}`,i=s?`${o}.0`:"1.0";let a;if(e==="real")a="return real * expR - imag * expI;";else if(e==="imag")a="return real * expI + imag * expR;";else throw new Error(`FFT component must be either "real" or "imag", got ${e}.`);this.userCode=`
      const float exponentMultiplier = ${r};

      float unaryOpComplex(float real, float expR, float imag, float expI) {
        ${a}
      }

      float mulMatDFT(int batch, int index) {
        float indexRatio = float(index) / float(${o});
        float exponentMultiplierTimesIndexRatio =
            exponentMultiplier * indexRatio;

        float result = 0.0;

        for (int i = 0; i < ${o}; i++) {
          // x = (-2|2 * PI / N) * index * i;
          float x = exponentMultiplierTimesIndexRatio * float(i);
          float expR = cos(x);
          float expI = sin(x);
          float real = getReal(batch, i);
          float imag = getImag(batch, i);

          result +=
              unaryOpComplex(real, expR, imag, expI) / ${i};
        }

        return result;
      }

      void main() {
        ivec2 coords = getOutputCoords();
        setOutput(mulMatDFT(coords[0], coords[1]));
      }
    `}}function Xy(n,e,t){const s=t.texData.get(n.dataId),o=q(n.shape),r=n.shape[n.shape.length-1],i=o/r,a=ne({inputs:{x:n},backend:t,attrs:{shape:[i,r]}}),l=a.shape,c=new dm("real",l,e),u=new dm("imag",l,e),h=[{dataId:s.complexTensorInfos.real.dataId,dtype:s.complexTensorInfos.real.dtype,shape:l},{dataId:s.complexTensorInfos.imag.dataId,dtype:s.complexTensorInfos.imag.dtype,shape:l}],d=t.runWebGLProgram(c,h,"float32"),p=t.runWebGLProgram(u,h,"float32"),f=As({inputs:{real:d,imag:p},backend:t});t.disposeIntermediateTensorInfo(d),t.disposeIntermediateTensorInfo(p);const m=ne({inputs:{x:f},backend:t,attrs:{shape:n.shape}});return t.disposeIntermediateTensorInfo(a),t.disposeIntermediateTensorInfo(f),m}function yV(n){const{inputs:e,backend:t}=n,{input:s}=e;return Xy(s,!1,t)}const wV={kernelName:ah,backendName:"webgl",kernelFunc:yV};class CV{constructor(e,t){this.outputShape=[],this.customUniforms=[{name:"value",type:"float"}],this.variableNames=["x"],this.outputShape=e,this.userCode=`
      void main() {
        // Input can be obtained from uniform value.
        setOutput(value);
      }
    `}}function Yi(n){const{backend:e,attrs:t}=n,{shape:s,value:o}=t;let{dtype:r}=t;if(r=r||zo(o),r==="string"){const i=Ye(r,q(s));return i.fill(o),e.makeTensorInfo(s,r,i)}else{const i=new CV(s,o),a=[[o]];return e.runWebGLProgram(i,[],r,a)}}const $V={kernelName:lh,backendName:"webgl",kernelFunc:Yi};class vV{constructor(e){this.variableNames=["Image"],this.outputShape=[];const t=e[2];this.outputShape=e,this.userCode=`
        void main() {
          ivec4 coords = getOutputCoords();
          int x = coords[2];

          int coordX = ${t} - x - 1;
          float outputValue;
          if(coordX >= 0 && coordX < ${t}) {
            outputValue = getImage(coords[0], coords[1], coordX, coords[3]);
          } else {
            outputValue = getImage(coords[0], coords[1], coords[2], coords[3]);
          }
          setOutput(outputValue);
        }
    `}}const IV={kernelName:ch,backendName:"webgl",kernelFunc:({inputs:n,backend:e})=>{const{image:t}=n,s=e,o=new vV(t.shape);return s.runWebGLProgram(o,[t],t.dtype)}};const pm="return floor(x);",kV=Se({opSnippet:pm,packedOpSnippet:pm,cpuKernelImpl:U3}),SV={kernelName:Kr,backendName:"webgl",kernelFunc:kV};const NV=`
  float s = sign(a) * sign(b);
  int ia = round(a);
  int ib = round(b);
  if (ib != 0) {
    // Windows (D3D) wants guaranteed non-zero int division at compile-time.
    return float(idiv(ia, ib, s));
  } else {
    return NAN;
  }
`,TV=`
  ivec4 ia = round(a);
  ivec4 ib = round(b);
  bvec4 cond = notEqual(ib, ivec4(0));
  ivec4 result = ivec4(0);
  vec4 s = sign(a) * sign(b);

  // Windows (D3D) wants guaranteed non-zero int division at compile-time.
  if (cond[0]) {
    result[0] = idiv(ia[0], ib[0], s[0]);
  }
  if (cond[1]) {
    result[1] = idiv(ia[1], ib[1], s[1]);
  }
  if (cond[2]) {
    result[2] = idiv(ia[2], ib[2], s[2]);
  }
  if (cond[3]) {
    result[3] = idiv(ia[3], ib[3], s[3]);
  }
  return vec4(result);
`,EV=Ct({opSnippet:NV,packedOpSnippet:TV,dtype:"int32"}),RV={kernelName:Xr,backendName:"webgl",kernelFunc:EV};class DV{constructor(e){this.variableNames=["A"];const t=Ft(),[s,o]=e;this.outputShape=e,this.userCode=`
      void main() {
        ivec3 coords = getOutputCoords();
        int texR = coords[0];
        int texC = coords[1];
        int depth = coords[2];
        vec2 uv = (vec2(texC, texR) + halfCR) / vec2(${o}.0, ${s}.0);

        vec4 values = ${t.texture2D}(A, uv);
        float value;
        if (depth == 0) {
          value = values.r;
        } else if (depth == 1) {
          value = values.g;
        } else if (depth == 2) {
          value = values.b;
        } else if (depth == 3) {
          value = values.a;
        }

        setOutput(floor(value * 255.0 + 0.5));
      }
    `}}class AV{constructor(e){this.variableNames=["A"],this.packedInputs=!1,this.packedOutput=!0;const t=Ft(),[s,o]=e;this.outputShape=e,this.userCode=`
      void main() {
        ivec3 coords = getOutputCoords();
        int texR = coords[0];
        int texC = coords[1];
        int depth = coords[2];

        vec4 result = vec4(0.);

        for(int row=0; row<=1; row++) {
          for(int col=0; col<=1; col++) {
            texC = coords[1] + row;
            depth = coords[2] + col;

            vec2 uv = (vec2(texC, texR) + halfCR) /
                       vec2(${o}.0, ${s}.0);
            vec4 values = ${t.texture2D}(A, uv);
            float value;
            if (depth == 0) {
              value = values.r;
            } else if (depth == 1) {
              value = values.g;
            } else if (depth == 2) {
              value = values.b;
            } else if (depth == 3) {
              value = values.a;
            }

            result[row * 2 + col] = floor(value * 255.0 + 0.5);
          }
        }

        ${t.output} = result;
      }
    `}}const FV={kernelName:Ww,backendName:"webgl",kernelFunc:OV};let wo,Hc=W().getBool("CANVAS2D_WILL_READ_FREQUENTLY_FOR_GPU");function OV(n){const{inputs:e,backend:t,attrs:s}=n;let{pixels:o}=e;const{numChannels:r}=s,i=typeof HTMLVideoElement<"u"&&o instanceof HTMLVideoElement,a=typeof HTMLImageElement<"u"&&o instanceof HTMLImageElement,[l,c]=i?[o.videoWidth,o.videoHeight]:[o.width,o.height],u=[c,l],h=[c,l,r];if(a||i){const m=W().getBool("CANVAS2D_WILL_READ_FREQUENTLY_FOR_GPU");(wo==null||m!==Hc)&&(Hc=m,wo=document.createElement("canvas").getContext("2d",{willReadFrequently:Hc})),wo.canvas.width=l,wo.canvas.height=c,wo.drawImage(o,0,0,l,c),o=wo.canvas}const d=t.makeTensorInfo(u,"int32");t.texData.get(d.dataId).usage=Xt.PIXELS,t.gpgpu.uploadPixelDataToTexture(t.getTexture(d.dataId),o);const p=W().getBool("WEBGL_PACK")?new AV(h):new DV(h),f=t.runWebGLProgram(p,[d],"int32");return t.disposeData(d.dataId),f}function _V(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r,bias:i,preluActivationWeights:a}=e,{strides:l,pad:c,dataFormat:u,dilations:h,dimRoundingMode:d,activation:p,leakyreluAlpha:f}=s,m=ts(u),g=yt(o.shape,r.shape,l,h,c,d,!1,m);let x;const b=[],w=i!=null,y=a!=null,C=p==="leakyrelu",v=()=>{const T=[o,r],S=(I,$)=>{if($==="NCHW"&&I.shape.length===1&&I.shape[0]!==1){const R=ne({inputs:{x:I},backend:t,attrs:{shape:[I.shape[0],1,1]}});return b.push(R),R}return I};if(w&&T.push(S(i,u)),y&&T.push(S(a,u)),C){const I=t.makeTensorInfo([],"float32",vs(f,"float32"));T.push(I),b.push(I)}return T};if(g.filterHeight===1&&g.filterWidth===1&&g.dilationHeight===1&&g.dilationWidth===1&&g.strideHeight===1&&g.strideWidth===1&&(g.padInfo.type==="SAME"||g.padInfo.type==="VALID"))x=Uy({x:o,filter:r,convInfo:g,backend:t,bias:i,activation:p,preluActivationWeights:a,leakyreluAlpha:f});else if(g.strideWidth<=2&&m==="channelsLast"&&W().getBool("WEBGL_EXP_CONV")){const T=p?Nr(p,!0):null,S=new Wy(g,w,T,y,C),I=[[g.padInfo.top,g.padInfo.left],[g.strideHeight,g.strideWidth],[g.dilationHeight,g.dilationWidth],[g.inHeight,g.inWidth]],$=v();x=t.runWebGLProgram(S,$,"float32",I)}else if(W().getBool("WEBGL_CONV_IM2COL"))x=Gy({x:o,filter:r,convInfo:g,backend:t,bias:i,activation:p,preluActivationWeights:a,leakyreluAlpha:f});else{const T=p?Nr(p,!1):null,S=new Vy(g,w,T,y,C),I=v();x=t.runWebGLProgram(S,I,"float32")}const N=ne({inputs:{x},backend:t,attrs:{shape:g.outShape}});return b.push(x),b.forEach(T=>t.disposeIntermediateTensorInfo(T)),N}const LV={kernelName:ka,backendName:"webgl",kernelFunc:_V};function MV(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,filter:r,bias:i,preluActivationWeights:a}=e,{strides:l,pad:c,dilations:u,dimRoundingMode:h,activation:d,leakyreluAlpha:p}=s,f=[];let m=u;m==null&&(m=[1,1]),k(kt(l,m),()=>`Error in depthwiseConv2d: Either strides or dilations must be 1. Got strides ${l} and dilations '${m}'`);const g=yt(o.shape,r.shape,l,m,c,h,!0),x=W().getBool("WEBGL_PACK_DEPTHWISECONV")&&g.strideWidth<=2&&g.outChannels/g.inChannels===1,b=d?Nr(d,x):null,w=[o,r],y=i!=null,C=a!=null,v=d==="leakyrelu";if(y&&w.push(i),C&&w.push(a),v){const I=t.makeTensorInfo([],"float32",vs(p,"float32"));w.push(I),f.push(I)}let N;x?N=new qy(g,y,b,C,v):N=new jy(g,y,b,C,v);const T=[[g.padInfo.top,g.padInfo.left],[g.strideHeight,g.strideWidth],[g.dilationHeight,g.dilationWidth],[g.inHeight,g.inWidth]],S=t.runWebGLProgram(N,w,"float32",T);return f.forEach(I=>t.disposeIntermediateTensorInfo(I)),S}const PV={kernelName:tg,backendName:"webgl",kernelFunc:MV};class BV{constructor(e,t,s,o){this.sliceDim=e,this.strides=t,this.paramsShape=o,this.variableNames=["x","indices"],this.outputShape=s;const r=_e(s.length);let i=`
    int index;`;for(let a=0;a<this.sliceDim;a++)i+=`
          index = round(getIndices(coords[0], ${a}));
          out_of_bounds = out_of_bounds || index < 0;
          out_of_bounds = out_of_bounds || index >= ${this.paramsShape[a]};
          flattenIndex += index * ${this.strides[a]};`;this.userCode=`
         void main() {
          ${r} coords = getOutputCoords();
          int flattenIndex = 0;
          bool out_of_bounds = false;

          ${i}

          setOutput(out_of_bounds ? 0.0 : getX(flattenIndex, coords[1]));
        }
      `}}function zV(n){const{inputs:e,backend:t}=n,{params:s,indices:o}=e,r=o.shape,i=r[r.length-1],a=q(s.shape),[l,c,u,h]=ld(s,o),d=ne({inputs:{x:o},backend:t,attrs:{shape:[c,i]}}),p=ne({inputs:{x:s},backend:t,attrs:{shape:[q(s.shape)/u,u]}});if(t.shouldExecuteOnCPU([s,o])||s.dtype==="string"){const x=t.readSync(o.dataId),b=t.bufferSync(s),w=G3(x,b,s.dtype,c,i,u,h,s.shape,a);return t.makeTensorInfo(l,s.dtype,w.values)}const f=new BV(i,h,[c,u],s.shape),m=t.runWebGLProgram(f,[p,d],p.dtype),g=ne({inputs:{x:m},backend:t,attrs:{shape:l}});return t.disposeIntermediateTensorInfo(d),t.disposeIntermediateTensorInfo(p),t.disposeIntermediateTensorInfo(m),g}const VV={kernelName:Mm,backendName:"webgl",kernelFunc:zV};class WV{constructor(e,t){this.variableNames=["A","indices"],this.outputShape=t,this.rank=t.length;const s=_e(this.rank),o=UV(e);this.userCode=`
      void main() {
        ${s} resRC = getOutputCoords();
        int index = int(getIndices(resRC.x, resRC.z));
        float inBounds = (index >= 0) && (index < ${e[2]}) ? 1.0 : 0.0;
        setOutput(inBounds * getA(${o}));
      }
    `}}function UV(n,e){const t=["resRC.x","resRC.y","resRC.z","resRC.w"],s=[];for(let o=0;o<n.length;o++)o===2?s.push("index"):s.push(`${t[o]}`);return s.join()}function Yy(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,indices:r}=e,{axis:i,batchDims:a}=s,l=Ce(i,o.shape)[0];if(W().get("DEBUG")){const b=t.readSync(r.dataId),w=o.shape[l];for(let y=0;y<b.length;++y){const C=b[y];k(C<=w-1&&C>=0,()=>`GatherV2: the index value ${C} is not in [0, ${w-1}]`)}}const c=Bx(o,r,l,a),u=q(r.shape),h=[],d=ne({inputs:{x:o},backend:t,attrs:{shape:[c.batchSize,c.outerSize,c.dimSize,c.sliceSize]}}),p=ne({inputs:{x:r},backend:t,attrs:{shape:[c.batchSize,u/c.batchSize]}});h.push(d),h.push(p);const f=[c.batchSize,c.outerSize,u/c.batchSize,c.sliceSize];if(t.shouldExecuteOnCPU([o,r])||o.dtype==="string"){const b=t.bufferSync(p),w=t.bufferSync(d),y=H3(w,b,f);return h.forEach(C=>t.disposeIntermediateTensorInfo(C)),t.makeTensorInfo(c.outputShape,y.dtype,y.values)}const m=new WV(d.shape,f),g=t.runWebGLProgram(m,[d,p],d.dtype);h.push(g);const x=ne({inputs:{x:g},backend:t,attrs:{shape:c.outputShape}});return h.forEach(b=>t.disposeIntermediateTensorInfo(b)),x}const GV={kernelName:gl,backendName:"webgl",kernelFunc:Yy};const HV="return float(a > b);",jV=`
  return vec4(greaterThan(a, b));
`,qV=Ct({opSnippet:HV,packedOpSnippet:jV,cpuKernelImpl:j3,dtype:"bool"}),KV={kernelName:xl,backendName:"webgl",kernelFunc:qV};const XV="return float(a >= b);",YV=`
  return vec4(greaterThanEqual(a, b));
`,ZV=Ct({opSnippet:XV,packedOpSnippet:YV,dtype:"bool",cpuKernelImpl:q3}),JV={kernelName:Yr,backendName:"webgl",kernelFunc:ZV};function QV(n){const{inputs:e,backend:t}=n,{input:s}=e;return Xy(s,!0,t)}const eW={kernelName:uh,backendName:"webgl",kernelFunc:QV};const tW="return float(!isnan(x) && !isinf(x));",nW=Se({opSnippet:tW,dtype:"bool"}),sW={kernelName:Jr,backendName:"webgl",kernelFunc:nW};const oW="return float(isinf(x));",rW=Se({opSnippet:oW,dtype:"bool"}),iW={kernelName:Qr,backendName:"webgl",kernelFunc:rW};const aW="return float(isnan(x));",lW=Se({opSnippet:aW,dtype:"bool"}),cW={kernelName:ei,backendName:"webgl",kernelFunc:lW};const uW="return float(a < b);",hW=`
  return vec4(lessThan(a, b));
`,dW=Ct({opSnippet:uW,packedOpSnippet:hW,cpuKernelImpl:K3,dtype:"bool"}),pW={kernelName:yl,backendName:"webgl",kernelFunc:dW};const fW="return float(a <= b);",mW=`
  return vec4(lessThanEqual(a, b));
`,gW=Ct({opSnippet:fW,packedOpSnippet:mW,cpuKernelImpl:X3,dtype:"bool"}),xW={kernelName:wl,backendName:"webgl",kernelFunc:gW};function bW(n){const{backend:e,attrs:t}=n,{start:s,stop:o,num:r}=t,i=Y3(s,o,r);return e.makeTensorInfo([i.length],"float32",i)}const yW={kernelName:Pm,backendName:"webgl",kernelFunc:bW};const wW=er+`
  return x < 0.0 ? 0./0. : log(x);
`,CW=`
  vec4 result = log(x);
  bvec4 isNaN = isnan(x);
  result.r = isNaN.r ? x.r : (x.r < 0.0 ? 0./0. : result.r);
  result.g = isNaN.g ? x.g : (x.g < 0.0 ? 0./0. : result.g);
  result.b = isNaN.b ? x.b : (x.b < 0.0 ? 0./0. : result.b);
  result.a = isNaN.a ? x.a : (x.a < 0.0 ? 0./0. : result.a);
  return result;
`,$W=Se({opSnippet:wW,packedOpSnippet:CW,cpuKernelImpl:Z3}),vW={kernelName:ti,backendName:"webgl",kernelFunc:$W};const IW=er+`
  return log(1.0 + x);
`,kW=Se({opSnippet:IW}),SW={kernelName:ni,backendName:"webgl",kernelFunc:kW};const NW="return float(a >= 1.0 && b >= 1.0);",TW=`
  return vec4(
    vec4(greaterThanEqual(a, vec4(1.0))) *
    vec4(greaterThanEqual(b, vec4(1.0))));
`,EW=Ct({opSnippet:NW,packedOpSnippet:TW,dtype:"bool"}),RW={kernelName:Cl,backendName:"webgl",kernelFunc:EW};const DW="return float(!(x >= 1.0));",AW=Se({opSnippet:DW}),FW={kernelName:$l,backendName:"webgl",kernelFunc:AW};const OW="return float(a >= 1.0 || b >= 1.0);",_W=`
  return min(
    vec4(greaterThanEqual(a, vec4(1.0))) +
    vec4(greaterThanEqual(b, vec4(1.0))),
    vec4(1.0));
`,LW=Ct({opSnippet:OW,packedOpSnippet:_W,dtype:"bool"}),MW={kernelName:vl,backendName:"webgl",kernelFunc:LW};class PW{constructor(e,t,s,o,r){this.variableNames=["x"],this.outputShape=[];const i=t,a=e[3]-1;this.outputShape=e;let l;const c=`float(${s}) + float(${o}) * sum`;r===.5?l=`inversesqrt(${c})`:r===1?l=`1.0/(${c})`:l=`exp(log(${c}) * float(-${r}));`,this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int r = coords[1];
        int c = coords[2];
        int d = coords[3];
        float x = getX(b, r, c, d);
        float sum = 0.0;
        for (int j = -${i}; j <= ${i}; j++) {
          int idx = d + j;
          if (idx >= 0 && idx <=  ${a}) {
            float z = getX(b, r, c, idx);
            sum += z * z;
          }
        }
        float val = x * ${l};
        setOutput(val);
      }
    `}}class BW{constructor(e,t,s,o,r){this.variableNames=["x"],this.outputShape=[],this.packedInputs=!0,this.packedOutput=!0;const i=t,a=e[3]-1;this.outputShape=e;let l;const c=`float(${s}) + float(${o}) * sum`;r===.5?l=`inversesqrt(${c})`:r===1?l=`1.0/(${c})`:l=`exp(log(${c}) * float(-${r}));`,this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords.x;
        int r = coords.y;
        int c = coords.z;
        int d = coords.w;

        bool hasNextCol = d < ${this.outputShape[3]};
        bool hasNextRow = c < ${this.outputShape[2]};

        vec4 sum = vec4(0.);
        vec4 xFragAtOutputCoords = getX(b, r, c, d);

        vec4 xAtOutputCoords = vec4(
          getChannel(xFragAtOutputCoords, vec2(c, d)),
          hasNextCol ?
            getChannel(xFragAtOutputCoords, vec2(c, d + 1)) : 0.0,
          hasNextRow ?
            getChannel(xFragAtOutputCoords , vec2(c + 1, d)) : 0.0,
          (hasNextRow && hasNextCol) ?
            getChannel(xFragAtOutputCoords, vec2(c + 1, d + 1)) : 0.0
        );

        int firstChannel = d - ${i};
        vec2 cache = vec2(0.);
        if(firstChannel >= 0){
          vec4 firstChannelFrag = getX(b, r, c, firstChannel);
          cache.x = getChannel(firstChannelFrag, vec2(c, firstChannel));
            if(hasNextRow){
              cache.y = getChannel(firstChannelFrag, vec2(c + 1, firstChannel));
            }
        }

        ivec2 depth = ivec2(d, d + 1);
        for (int j = - ${i}; j <= ${i}; j++) {
          ivec2 idx = depth + j;
          bvec2 aboveLowerBound = greaterThanEqual(idx, ivec2(0));
          bvec2 belowUpperBound = lessThanEqual(idx, ivec2(${a}));

          bool depthInRange = aboveLowerBound.x && belowUpperBound.x;
          bool depthPlusOneInRange = aboveLowerBound.y && belowUpperBound.y;

          if(depthInRange || depthPlusOneInRange){
            vec4 z = vec4(0.);
            vec4 xFragAtCurrentDepth;
            z.xz = cache.xy;
            if(depthPlusOneInRange && hasNextCol){
              xFragAtCurrentDepth = idx.y != d ?
                getX(b, r, c, idx.y) : xFragAtOutputCoords;
              z.y = getChannel(xFragAtCurrentDepth, vec2(c, idx.y));
              if(hasNextRow){
                z.w = getChannel(xFragAtCurrentDepth, vec2(c + 1, idx.y));
              }
            }
            cache.xy = z.yw;
            sum += z * z;
          }
        }
        vec4 result = xAtOutputCoords * ${l};
        setOutput(result);
      }
    `}}const zW=n=>{const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{depthRadius:r,bias:i,alpha:a,beta:l}=s,c=W().getBool("WEBGL_PACK_NORMALIZATION")?new BW(o.shape,r,i,a,l):new PW(o.shape,r,i,a,l);return t.runWebGLProgram(c,[o],o.dtype)},VW={kernelName:Il,backendName:"webgl",kernelFunc:zW};class WW{constructor(e,t,s,o,r){this.variableNames=["inputImage","outputImage","dy"],this.outputShape=[],this.outputShape=e,this.depth=e[3],this.depthRadius=t,this.bias=s,this.alpha=o,this.beta=r,this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int r = coords[1];
        int c = coords[2];

        float result = 0.0;
        for (int d = 0; d < ${this.depth}; ++d) {
          int depthBegin = int(max(0.0, float(d - ${t})));
          int depthEnd = int(min(float(${this.depth}),
              float(d + ${t} + 1)));

          const int MIN_DEPTH_BEGIN = 0;
          const int MAX_DEPTH_END = ${this.depth};

          float norm = 0.0;
          for (int k = MIN_DEPTH_BEGIN; k < MAX_DEPTH_END; ++k) {
            if (k < depthBegin){
              continue;
            }
            else if (k >= depthBegin && k < depthEnd) {
              norm += getInputImage(b, r, c, k) * getInputImage(b, r, c, k);
            }
            else {
              break;
            }
          }

          norm = float(${o}) * norm + float(${s});

          for(int k = MIN_DEPTH_BEGIN; k < MAX_DEPTH_END; ++k){
            if (k < depthBegin){
              continue;
            }
            else if (k >= depthBegin && k < depthEnd){
              float dyi = -2.0 * float(${o})
                * float(${r})
                * getInputImage(b, r, c, k) * getOutputImage(b, r, c, d)
                / norm;
              if (k == d) {
                dyi += pow(norm, -1.0 * ${r});
              }
              if (k == coords[3]) {
                dyi *= getDy(b, r, c, d);
                result += dyi;
              }
            }
            else {
              break;
            }
          }
      }
      setOutput(result);
      }
    `}}const UW=n=>{const{inputs:e,backend:t,attrs:s}=n,{x:o,y:r,dy:i}=e,{depthRadius:a,bias:l,alpha:c,beta:u}=s,h=new WW(o.shape,a,l,c,u);return t.runWebGLProgram(h,[o,r,i],o.dtype)},GW={kernelName:dh,backendName:"webgl",kernelFunc:UW};function HW(n,e,t,s){const o=q(e),i=q(n.shape)/o,a=ne({inputs:{x:n},attrs:{shape:[i,o]},backend:s}),l=bo(a,n.dtype,"max",s),c=ne({inputs:{x:l},attrs:{shape:t},backend:s});return s.disposeIntermediateTensorInfo(a),s.disposeIntermediateTensorInfo(l),c}function Zy(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{reductionIndices:r,keepDims:i}=s,a=o.shape.length,l=Ce(r,o.shape);let c=l;const u=Ke(c,a),h=u!=null,d=t.shouldExecuteOnCPU([o]);let p=o;if(h){if(d){const w=t.texData.get(p.dataId).values,y=new Array(a);for(let N=0;N<y.length;N++)y[N]=o.shape[u[N]];const C=gp(w,o.shape,o.dtype,u,y);p=t.makeTensorInfo(y,o.dtype);const v=t.texData.get(p.dataId);v.values=C}else p=$c(o,u,t);c=Qe(c.length,a)}wt("max",c,a);const[f,m]=mt(p.shape,c);let g=f;i&&(g=ot(f,l));let x;if(d){const w=t.texData.get(p.dataId).values,y=J3(w,q(m),g,o.dtype);x=t.makeTensorInfo(g,o.dtype);const C=t.texData.get(x.dataId);C.values=y}else x=HW(p,m,g,t);return h&&t.disposeIntermediateTensorInfo(p),x}const jW={kernelName:kl,backendName:"webgl",kernelFunc:Zy};const qW=xp+`
  return max(a, b);
`,KW=`
  vec4 result = vec4(max(a, b));
  bvec4 isNaNA = isnan(a);
  bvec4 isNaNB = isnan(b);
  bvec4 isNaN = bvec4(isNaNA.x || isNaNB.x, isNaNA.y || isNaNB.y, isNaNA.z || isNaNB.z, isNaNA.w || isNaNB.w);
  `+xo+`
  return result;
`,XW=Ct({opSnippet:qW,packedOpSnippet:KW,cpuKernelImpl:Q3}),YW={kernelName:si,backendName:"webgl",kernelFunc:XW};function ZW(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e;qi(o,"maxPool");const{filterSize:r,strides:i,pad:a,dimRoundingMode:l}=s,c=1;k(kt(i,c),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${i} and dilations '${c}'`);const u=cn(o.shape,r,i,c,a,l);if(u.filterWidth===1&&u.filterHeight===1&&Re(u.inShape,u.outShape))return jt({inputs:{x:o},backend:t});const h=new Tr(u,"max",!1);return t.runWebGLProgram(h,[o],o.dtype)}const JW={kernelName:Sl,backendName:"webgl",kernelFunc:ZW};function QW(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{filterSize:r,strides:i,pad:a,dataFormat:l,dimRoundingMode:c}=s,u=[1,1,1],h=es(o.shape,r,i,u,a,c,l),d=new yp(h,"max",!1);return t.runWebGLProgram(d,[o],o.dtype)}const eU={kernelName:Nl,backendName:"webgl",kernelFunc:QW};class tU{constructor(e){this.variableNames=["dy","maxPos"],this.outputShape=e.inShape;const t=e.strideHeight,s=e.strideWidth,o=e.dilationHeight,r=e.effectiveFilterHeight,i=e.effectiveFilterWidth,a=r-1-e.padInfo.top,l=i-1-e.padInfo.left,c=r*i-1;this.userCode=`
      const ivec2 pads = ivec2(${a}, ${l});

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];

        ivec2 dyRCCorner = coords.yz - pads;
        int dyRCorner = dyRCCorner.x;
        int dyCCorner = dyRCCorner.y;

        // Convolve dy(?, ?, d) with pos mask(:, :, d) to get dx(xR, xC, d).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;
        for (int wR = 0; wR < ${r};
          wR += ${o}) {
          float dyR = float(dyRCorner + wR) / ${t}.0;

          if (dyR < 0.0 || dyR >= ${e.outHeight}.0 || fract(dyR) > 0.0) {
            continue;
          }
          int idyR = int(dyR);

          for (int wC = 0; wC < ${i}; wC++) {
            float dyC = float(dyCCorner + wC) / ${s}.0;

            if (dyC < 0.0 || dyC >= ${e.outWidth}.0 ||
                fract(dyC) > 0.0) {
              continue;
            }
            int idyC = int(dyC);

            float dyValue = getDy(b, idyR, idyC, d);
            int maxPosValue = ${c} - int(getMaxPos(b, idyR, idyC, d));

            // Get the current value, check it against the value from the
            // position matrix.
            int curPosValue = wR * ${i} + wC;
            float mask = float(maxPosValue == curPosValue ? 1.0 : 0.0);

            dotProd += dyValue * mask;
          }
        }
        setOutput(dotProd);
      }
    `}}class nU{constructor(e){this.variableNames=["dy","maxPos"],this.outputShape=e.inShape;const t=e.strideDepth,s=e.strideHeight,o=e.strideWidth,r=e.dilationDepth,i=e.dilationHeight,a=e.dilationWidth,l=e.effectiveFilterDepth,c=e.effectiveFilterHeight,u=e.effectiveFilterWidth,h=l-1-e.padInfo.front,d=c-1-e.padInfo.top,p=u-1-e.padInfo.left,f=l*c*u-1;this.userCode=`
      const ivec3 pads = ivec3(${h}, ${d}, ${p});

      void main() {
        ivec5 coords = getOutputCoords();
        int batch = coords.x;
        int ch = coords.u;

        ivec3 dyCorner = ivec3(coords.y, coords.z, coords.w) - pads;
        int dyDCorner = dyCorner.x;
        int dyRCorner = dyCorner.y;
        int dyCCorner = dyCorner.z;

        // Convolve dy(?, ?, ?, ch) with pos mask(:, :, :, d) to get
        // dx(xD, xR, xC, ch).
        // ? = to be determined. : = across all values in that axis.
        float dotProd = 0.0;

        for (int wD = 0; wD < ${l};
           wD += ${r}) {
          float dyD = float(dyDCorner + wD) / ${t}.0;

          if (dyD < 0.0 || dyD >= ${e.outDepth}.0 || fract(dyD) > 0.0) {
            continue;
          }
          int idyD = int(dyD);

          for (int wR = 0; wR < ${c};
              wR += ${i}) {
            float dyR = float(dyRCorner + wR) / ${s}.0;

            if (dyR < 0.0 || dyR >= ${e.outHeight}.0 ||
                fract(dyR) > 0.0) {
              continue;
            }
            int idyR = int(dyR);

            for (int wC = 0; wC < ${u};
                wC += ${a}) {
              float dyC = float(dyCCorner + wC) / ${o}.0;

              if (dyC < 0.0 || dyC >= ${e.outWidth}.0 ||
                  fract(dyC) > 0.0) {
                continue;
              }
              int idyC = int(dyC);

              float dyValue = getDy(batch, idyD, idyR, idyC, ch);
              int maxPosValue = ${f} -
                  int(getMaxPos(batch, idyD, idyR, idyC, ch));

              // Get the current value, check it against the value from the
              // position matrix.
              int curPosValue =
                  wD * ${c} * ${u} +
                  wR * ${u} + wC;
              float mask = float(maxPosValue == curPosValue ? 1.0 : 0.0);

              dotProd += dyValue * mask;
            }
          }
        }
        setOutput(dotProd);
      }
    `}}function sU(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r}=e,i=r,{filterSize:a,strides:l,pad:c,dimRoundingMode:u}=s,h=[1,1,1],d=es(i.shape,a,l,h,c,u),p=new yp(d,"max",!0),f=t.runWebGLProgram(p,[i],i.dtype),m=new nU(d),g=t.runWebGLProgram(m,[o,f],i.dtype);return t.disposeIntermediateTensorInfo(f),g}const oU={kernelName:fh,backendName:"webgl",kernelFunc:sU};function rU(n){const{inputs:e,backend:t,attrs:s}=n,{dy:o,input:r,output:i}=e,a=r;qi([r,i],"maxPoolGrad");const{filterSize:l,strides:c,pad:u,dimRoundingMode:h}=s,d=cn(a.shape,l,c,1,u,h),p=!0,f=new Tr(d,"max",p),m=t.runWebGLProgram(f,[a],a.dtype),g=new tU(d),x=t.runWebGLProgram(g,[o,m],a.dtype);return t.disposeIntermediateTensorInfo(m),x}const iU={kernelName:ph,backendName:"webgl",kernelFunc:rU};function aU(n,e,t,s){let o=new Tr(t,"max",!1);const r=s.runWebGLProgram(o,[n],"float32");o=new Tr(t,"max",!0,!0,e);const i=s.runWebGLProgram(o,[n],"float32");return[r,i]}const lU={kernelName:Bm,backendName:"webgl",kernelFunc:({inputs:n,attrs:e,backend:t})=>{const{x:s}=n,{filterSize:o,strides:r,pad:i,includeBatchInIndex:a}=e,l=t;k(s.shape.length===4,()=>`Error in maxPool: input must be rank 4 but got rank ${s.shape.length}.`);const c=[1,1];k(kt(r,c),()=>`Error in maxPool: Either strides or dilations must be 1. Got strides ${r} and dilations '${c}'`);const u=cn(s.shape,o,r,c,i),[h,d]=aU(s,a,u,l);return[h,d]}};function cU(n,e,t,s){const o=q(e),i=q(n.shape)/o,a=ne({inputs:{x:n},attrs:{shape:[i,o]},backend:s}),l=bo(a,"float32","mean",s),c=ne({inputs:{x:l},attrs:{shape:t},backend:s});return s.disposeIntermediateTensorInfo(a),s.disposeIntermediateTensorInfo(l),c}const uU={kernelName:Tl,backendName:"webgl",kernelFunc:({inputs:n,attrs:e,backend:t})=>{const{x:s}=n,{keepDims:o,axis:r}=e,i=t,a=s.shape.length,l=Ce(r,s.shape);let c=l;const u=Ke(c,a),h=u!=null,d=i.shouldExecuteOnCPU([s]),p=[];let f=s;if(h){if(d){const y=i.texData.get(f.dataId).values,C=new Array(a);for(let T=0;T<C.length;T++)C[T]=s.shape[u[T]];const v=gp(y,s.shape,s.dtype,u,C);f=i.makeTensorInfo(C,s.dtype);const N=i.texData.get(f.dataId);N.values=v}else f=$c(s,u,i);p.push(f),c=Qe(c.length,a)}wt("sum",c,a);const[m,g]=mt(f.shape,c);let x=m;o&&(x=ot(m,l));const b=cU(f,g,x,i);for(const w of p)i.disposeIntermediateTensorInfo(w);return b}};function hU(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s,a=o.shape.length,l=Ce(r,o.shape);let c=l;const u=Ke(c,a);let h=o;u!=null&&(h=At({inputs:{x:o},backend:t,attrs:{perm:u}}),c=Qe(c.length,o.shape.length)),wt("min",c,a);const[d,p]=mt(h.shape,c),f=q(p),m=ne({inputs:{x:h},backend:t,attrs:{shape:[-1,f]}}),g=bo(m,m.dtype,"min",t);let x;if(i){const b=ot(d,l);x=ne({inputs:{x:g},backend:t,attrs:{shape:b}})}else x=ne({inputs:{x:g},backend:t,attrs:{shape:d}});return t.disposeIntermediateTensorInfo(m),t.disposeIntermediateTensorInfo(g),u!=null&&t.disposeIntermediateTensorInfo(h),x}const dU={kernelName:El,backendName:"webgl",kernelFunc:hU};const pU=xp+`
  return min(a, b);
`,fU=`
  vec4 result = vec4(min(a, b));
  bvec4 isNaNA = isnan(a);
  bvec4 isNaNB = isnan(b);
  bvec4 isNaN = bvec4(isNaNA.x || isNaNB.x, isNaNA.y || isNaNB.y, isNaNA.z || isNaNB.z, isNaNA.w || isNaNB.w);
  `+xo+`
  return result;
`,mU=Ct({opSnippet:pU,packedOpSnippet:fU,cpuKernelImpl:eP}),gU={kernelName:oi,backendName:"webgl",kernelFunc:mU};class xU{constructor(e,t,s){this.variableNames=["x"],this.outputShape=t.map((u,h)=>u[0]+e[h]+u[1]);const o=e.length,r=_e(o),i=t.map(u=>u[0]).join(","),a=t.map((u,h)=>u[0]+e[h]).join(","),l=["coords[0]","coords[1]","coords[2]","coords[3]"].slice(0,o),c=s==="reflect"?0:1;if(o===1){this.userCode=`
        int start = ${i};
        int end = ${a};

        void main() {
          int outC = getOutputCoords();
          if (outC < start) {
            outC = start * 2 - outC - ${c};
          } else if(outC >= end) {
            outC = (end - 1) * 2 - outC + ${c};
          }
          setOutput(getX(outC - start));
        }
      `;return}this.userCode=`
      ${r} start = ${r}(${i});
      ${r} end = ${r}(${a});

      void main() {
        ${r} outC = getOutputCoords();
        for (int i = 0; i < ${o}; i++) {
          if (outC[i] < start[i]) {
            outC[i] = start[i] * 2 - outC[i] - ${c};
          } else if(outC[i] >= end[i]) {
            outC[i] = (end[i] - 1) * 2 - outC[i] + ${c};
          }
        }
        ${r} coords = outC - start;
        setOutput(getX(${l}));
      }
    `}}class bU{constructor(e,t,s){this.variableNames=["x"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=t.map((f,m)=>f[0]+e[m]+f[1]);const o=e.length,r=_e(o),i=t.map(f=>f[0]).join(","),a=t.map((f,m)=>f[0]+e[m]).join(","),l=Rt("rc",o),c=Rt("source",o),u=`${l[o-1]} < ${this.outputShape[o-1]}`,h=o===1?"source":`vec2(${c.slice(-2).join()})`,d=s==="reflect"?0:1;let p="";if(o===1){const f=`
        ${r} source = rc;
        if (source < start) {
          source = start * 2 - source - ${d};
        } else if (source >= end) {
          source = (end - 1) * 2 - source + ${d};
        }
        source -= start;
      `;p=`
        ${r} rc = outputLoc;
        ${f}
        result[0] = getChannel(getX(${c.join()}), ${h});
        ${l[o-1]} += 1;
        if(${u}) {
          ${f}
          result[1] = getChannel(getX(${c.join()}), ${h});
        }
      `}else{const f=`
        ${r} source = rc;
        ${r} lt = ${r}(lessThan(source, start));
        ${r} gte = ${r}(greaterThanEqual(source, end));
        ${r} orig = 1 - (lt + gte);
        source = orig * source +
                lt * (start * 2 - source - ${d}) +
                gte * ((end - 1) * 2 - source + ${d});
        source -= start;
      `;p=`
        ${r} rc = outputLoc;
        ${f}
        result[0] = getChannel(getX(${c.join()}), ${h});
        ${l[o-1]} += 1;
        if(${u}) {
          ${f}
          result[1] = getChannel(getX(${c.join()}), ${h});
        }
        rc = outputLoc;
        ${l[o-2]} += 1;
        if(${l[o-2]} < ${this.outputShape[o-2]}) {
          ${f}
          result[2] = getChannel(getX(${c.join()}), ${h});
          ${l[o-1]} += 1;
          if(${u}) {
            ${f}
            result[3] = getChannel(getX(${c.join()}), ${h});
          }
        }
      `}this.userCode=`
      const ${r} start = ${r}(${i});
      const ${r} end = ${r}(${a});

      void main() {
        ${r} outputLoc = getOutputCoords();
        vec4 result = vec4(0.);
        ${p}
        setOutput(result);
      }
    `}}const yU=({inputs:n,backend:e,attrs:t})=>{const{x:s}=n,{paddings:o,mode:r}=t,i=W().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new bU(s.shape,o,r):new xU(s.shape,o,r);return e.runWebGLProgram(i,[s],s.dtype)},wU={kernelName:Rl,backendName:"webgl",kernelFunc:yU};const CU=`if (b == 0.0) return NAN;
  return mod(a, b);`,$U=`
  vec4 result = mod(a, b);
  bvec4 isNaN = equal(b, vec4(0.0));
  `+xo+`
  return result;
`,vU=Ct({opSnippet:CU,packedOpSnippet:$U}),IU={kernelName:ri,backendName:"webgl",kernelFunc:vU};class kU{constructor(e,t,s){this.variableNames=["probs"],this.customUniforms=[{name:"seed",type:"float"}],this.outputShape=[e,s],this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];

        float r = random(seed);
        float cdf = 0.0;

        for (int i = 0; i < ${t-1}; i++) {
          cdf += getProbs(batch, i);

          if (r < cdf) {
            setOutput(float(i));
            return;
          }
        }

        // If no other event happened, last event happened.
        setOutput(float(${t-1}));
      }
    `}}const SU=`
if (a == b) {
  return 1.0;
};
return a / b;`,NU=`
  // vec4 one = vec4(equal(a, b));
  // return one + (vec4(1.0) - one) * a / b;
  vec4 result = a / b;
  if(a.x == b.x) {
    result.x = 1.;
  }
  if(a.y == b.y) {
    result.y = 1.;
  }
  if(a.z == b.z) {
    result.z = 1.;
  }
  if(a.w == b.w) {
    result.w = 1.;
  }

  return result;
`,Jy=Ct({opSnippet:SU,packedOpSnippet:NU,checkOutOfBounds:!0}),TU={kernelName:Ur,backendName:"webgl",kernelFunc:Jy};const fm="return a - b;",Qy=Ct({opSnippet:fm,packedOpSnippet:fm,supportsComplex:!0,cpuKernelImpl:CP}),EU={kernelName:Ci,backendName:"webgl",kernelFunc:Qy};function ew(n){const{inputs:e,backend:t,attrs:s}=n,{logits:o}=e,{dim:r}=s,i=Ce([r],o.shape),a=Zy({inputs:{x:o},backend:t,attrs:{reductionIndices:i,keepDims:!1}}),l=ot(a.shape,i),c=ne({inputs:{x:a},backend:t,attrs:{shape:l}}),u=Qy({inputs:{a:o,b:c},backend:t}),h=Ky({inputs:{x:u},backend:t}),d=vc({inputs:{x:h},backend:t,attrs:{axis:i,keepDims:!1}}),p=ne({inputs:{x:d},backend:t,attrs:{shape:l}}),f=Jy({inputs:{a:h,b:p},backend:t});return t.disposeIntermediateTensorInfo(a),t.disposeIntermediateTensorInfo(c),t.disposeIntermediateTensorInfo(u),t.disposeIntermediateTensorInfo(h),t.disposeIntermediateTensorInfo(d),t.disposeIntermediateTensorInfo(p),f}const RU={kernelName:Kl,backendName:"webgl",kernelFunc:ew};function DU(n){const{inputs:e,backend:t,attrs:s}=n,{logits:o}=e,{numSamples:r,seed:i,normalized:a}=s,l=a?o:ew({inputs:{logits:o},backend:t,attrs:{dim:o.shape.length-1}}),c=l.shape[0],u=l.shape[1],h=new kU(c,u,r),d=[[i]],p=t.runWebGLProgram(h,[l],"int32",d);return a||t.disposeIntermediateTensorInfo(l),p}const AU={kernelName:zm,backendName:"webgl",kernelFunc:DU};const FU=hn+`
  return -x;
`,OU=`
  vec4 result = -x;
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`;function _U(n){const{inputs:e,backend:t}=n,{x:s}=e;if(t.shouldExecuteOnCPU([s])){const r=t.texData.get(s.dataId),[i,a]=nP(r.values,s.shape,s.dtype);return t.makeTensorInfo(a,s.dtype,i)}let o;return W().getBool("WEBGL_PACK_UNARY_OPERATIONS")?o=new hs(s.shape,OU):o=new Dn(s.shape,FU),t.runWebGLProgram(o,[s],s.dtype)}const LU={kernelName:Dl,backendName:"webgl",kernelFunc:_U};const MU=nd;function PU(n){Kt("tf.nonMaxSuppression() in webgl locks the UI thread. Call tf.nonMaxSuppressionAsync() instead");const{inputs:e,backend:t,attrs:s}=n,{boxes:o,scores:r}=e,{maxOutputSize:i,iouThreshold:a,scoreThreshold:l}=s,c=t.readSync(o.dataId),u=t.readSync(r.dataId),{selectedIndices:h}=MU(c,u,i,a,l);return t.makeTensorInfo([h.length],"int32",new Int32Array(h))}const BU={kernelName:mh,backendName:"webgl",kernelFunc:PU};const zU=sd;function VU(n){Kt("tf.nonMaxSuppression() in webgl locks the UI thread. Call tf.nonMaxSuppressionAsync() instead");const{inputs:e,backend:t,attrs:s}=n,{boxes:o,scores:r}=e,{maxOutputSize:i,iouThreshold:a,scoreThreshold:l,padToMaxOutputSize:c}=s,u=t.readSync(o.dataId),h=t.readSync(r.dataId),{selectedIndices:d,validOutputs:p}=zU(u,h,i,a,l,c);return[t.makeTensorInfo([d.length],"int32",new Int32Array(d)),t.makeTensorInfo([],"int32",new Int32Array([p]))]}const WU={kernelName:gh,backendName:"webgl",kernelFunc:VU};const UU=od;function GU(n){Kt("tf.nonMaxSuppression() in webgl locks the UI thread. Call tf.nonMaxSuppressionAsync() instead");const{inputs:e,backend:t,attrs:s}=n,{boxes:o,scores:r}=e,{maxOutputSize:i,iouThreshold:a,scoreThreshold:l,softNmsSigma:c}=s,u=t.readSync(o.dataId),h=t.readSync(r.dataId),d=i,p=a,f=l,m=c,{selectedIndices:g,selectedScores:x}=UU(u,h,d,p,f,m);return[t.makeTensorInfo([g.length],"int32",new Int32Array(g)),t.makeTensorInfo([x.length],"float32",new Float32Array(x))]}const HU={kernelName:xh,backendName:"webgl",kernelFunc:GU};class jU{constructor(e,t,s,o){this.variableNames=["indices"],this.outputShape=[e,t],this.userCode=`
      void main() {
        ivec2 coords = getOutputCoords();
        int index = round(getIndices(coords.x));
        setOutput(mix(float(${o}), float(${s}),
                      float(index == coords.y)));
      }
    `}}const qU=n=>{const{inputs:e,backend:t,attrs:s}=n,{indices:o}=e,{dtype:r,depth:i,onValue:a,offValue:l}=s,c=q(o.shape),u=new jU(c,i,a,l),h=ne({inputs:{x:o},backend:t,attrs:{shape:[c]}}),d=t.runWebGLProgram(u,[h],r);t.disposeIntermediateTensorInfo(h);const p=[...o.shape,i],f=ne({inputs:{x:d},backend:t,attrs:{shape:p}});return t.disposeIntermediateTensorInfo(d),f},KU={kernelName:Ol,backendName:"webgl",kernelFunc:qU};function Za(n){const{inputs:e,backend:t}=n,{x:s}=e;if(s.dtype==="complex64"){const o=Xi({inputs:{input:s},backend:t}),r=Za({inputs:{x:o},backend:t}),i=Ic({inputs:{input:s},backend:t}),a=Za({inputs:{x:i},backend:t}),l=As({inputs:{real:r,imag:a},backend:t});return t.disposeIntermediateTensorInfo(o),t.disposeIntermediateTensorInfo(r),t.disposeIntermediateTensorInfo(i),t.disposeIntermediateTensorInfo(a),l}else return Yi({attrs:{shape:s.shape,dtype:s.dtype,value:s.dtype==="string"?"":0},backend:t})}const XU={kernelName:Zl,backendName:"webgl",kernelFunc:Za};function tw(n){const{inputs:e,backend:t}=n,{x:s}=e;if(s.dtype==="string")throw new Error("onesLike is not supported under string dtype");if(s.dtype==="complex64"){const o=Xi({inputs:{input:s},backend:t}),r=tw({inputs:{x:o},backend:t}),i=Ic({inputs:{input:s},backend:t}),a=Za({inputs:{x:i},backend:t}),l=As({inputs:{real:r,imag:a},backend:t});return t.disposeIntermediateTensorInfo(o),t.disposeIntermediateTensorInfo(r),t.disposeIntermediateTensorInfo(i),t.disposeIntermediateTensorInfo(a),l}else return Yi({attrs:{shape:s.shape,dtype:s.dtype,value:1},backend:t})}const YU={kernelName:Fl,backendName:"webgl",kernelFunc:tw};function ZU(n){const{inputs:e,backend:t,attrs:s}=n,{axis:o}=s;if(e.length===1)return Ru({inputs:{input:e[0]},backend:t,attrs:{dim:o}});const r=e[0].shape,i=e[0].dtype;e.forEach(u=>{Mu(r,u.shape,"All tensors passed to stack must have matching shapes"),k(i===u.dtype,()=>"All tensors passed to stack must have matching dtypes")});const a=[],l=e.map(u=>{const h=Ru({inputs:{input:u},backend:t,attrs:{dim:o}});return a.push(h),h}),c=zy({inputs:l,backend:t,attrs:{axis:o}});return a.forEach(u=>t.disposeIntermediateTensorInfo(u)),c}const JU={kernelName:_l,backendName:"webgl",kernelFunc:ZU};class QU{constructor(e,t,s){this.variableNames=["x"],this.customUniforms=[{name:"value",type:"float"}],this.outputShape=t.map((c,u)=>c[0]+e[u]+c[1]);const o=e.length,r=_e(o),i=t.map(c=>c[0]).join(","),a=t.map((c,u)=>c[0]+e[u]).join(","),l=["coords[0]","coords[1]","coords[2]","coords[3]"].slice(0,o);if(o===1){this.userCode=`
        int start = ${i};
        int end = ${a};

        void main() {
          int outC = getOutputCoords();
          if (outC < start || outC >= end) {
            setOutput(value);
          } else {
            setOutput(getX(outC - start));
          }
        }
      `;return}this.userCode=`
      ${r} start = ${r}(${i});
      ${r} end = ${r}(${a});

      void main() {
        ${r} outC = getOutputCoords();
        if (any(lessThan(outC, start)) || any(greaterThanEqual(outC, end))) {
          setOutput(value);
        } else {
          ${r} coords = outC - start;
          setOutput(getX(${l}));
        }
      }
    `}}class eG{constructor(e,t,s){this.variableNames=["x"],this.packedInputs=!0,this.packedOutput=!0,this.customUniforms=[{name:"value",type:"float"}],this.outputShape=t.map((m,g)=>m[0]+e[g]+m[1]);const o=e.length,r=_e(o),i=t.map(m=>m[0]).join(","),a=t.map((m,g)=>m[0]+e[g]).join(","),l=Rt("rc",o),c=Rt("source",o),u=`${l[o-1]} < ${this.outputShape[o-1]}`,h=o===1?"source":`vec2(${c.slice(-2).join()})`,d=[`${r} rc = outputLoc;`,`${l[o-1]} += 1;
       if(${u}) {
      `,o===1?"":`}
       rc = outputLoc;
       ${l[o-2]} += 1;
       if(${l[o-2]} < ${this.outputShape[o-2]}) {`,o===1?"":`  ${l[o-1]} += 1;
         if(${u}) {`],p=o===1?"rc < start || rc >= end":"any(lessThan(rc, start)) || any(greaterThanEqual(rc, end))";let f="";for(let m=0,g=o===1?2:4;m<g;m++)f+=`
        ${d[m]}
        if (${p}) {
          result[${m}] = float(value);
        } else {
          ${r} source = rc - start;
          result[${m}] = getChannel(getX(${c.join()}), ${h});
        }
      `;f+=o===1?"} ":"}}",this.userCode=`
      const ${r} start = ${r}(${i});
      const ${r} end = ${r}(${a});

      void main() {
        ${r} outputLoc = getOutputCoords();
        vec4 result = vec4(0.);
        ${f}
        setOutput(result);
      }
    `}}const nw=n=>{const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{paddings:r,constantValue:i}=s;if(q(o.shape)===0){const c=r.map((u,h)=>u[0]+o.shape[h]+u[1]);return Yi({backend:t,attrs:{shape:c,value:i,dtype:o.dtype}})}const a=W().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new eG(o.shape,r,i):new QU(o.shape,r,i),l=[[i]];return t.runWebGLProgram(a,[o],o.dtype,l)},tG={kernelName:Ll,backendName:"webgl",kernelFunc:nw};const nG=`
  if(a < 0.0 && floor(b) < b){
    return NAN;
  }
  if (b == 0.0) {
    return 1.0;
  }
  return (round(mod(b, 2.0)) != 1) ?
      pow(abs(a), b) : sign(a) * pow(abs(a), b);
`,sG=`
  // isModRound1 has 1 for components with round(mod(b, 2.0)) == 1, 0 otherwise.
  vec4 isModRound1 = vec4(equal(round(mod(b, 2.0)), ivec4(1)));
  vec4 multiplier = sign(a) * isModRound1 + (vec4(1.0) - isModRound1);
  vec4 result = multiplier * pow(abs(a), b);

  // Ensure that a^0 = 1, including 0^0 = 1 as this correspond to TF and JS
  bvec4 isExpZero = equal(b, vec4(0.0));
  result.r = isExpZero.r ? 1.0 : result.r;
  result.g = isExpZero.g ? 1.0 : result.g;
  result.b = isExpZero.b ? 1.0 : result.b;
  result.a = isExpZero.a ? 1.0 : result.a;

  bvec4 isNaN1 = lessThan(a, vec4(0.0));
  bvec4 isNaN2 = lessThan(floor(b), b);
  bvec4 isNaN = bvec4(isNaN1.x && isNaN2.x, isNaN1.y && isNaN2.y, isNaN1.z && isNaN2.z, isNaN1.w && isNaN2.w);
  `+xo+`
  return result;
`,oG=Ct({opSnippet:nG,packedOpSnippet:sG}),rG={kernelName:ai,backendName:"webgl",kernelFunc:oG};function iG(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{axis:r,keepDims:i}=s,a=o.shape.length,l=[],c=Ce(r,o.shape);let u=c;const h=Ke(u,a);let d=o;h!=null&&(d=At({inputs:{x:o},backend:t,attrs:{perm:h}}),u=Qe(u.length,a),l.push(d)),wt("prod",u,a);let p;if(t.shouldExecuteOnCPU([d])){const f=t.texData.get(d.dataId).values,{outVals:m,outShape:g,outDtype:x}=oP(d.shape,d.dtype,f,u);p=t.makeTensorInfo(g,x,m)}else{const[f,m]=mt(d.shape,u),g=q(m),x=ne({inputs:{x:d},backend:t,attrs:{shape:[-1,g]}}),b=Eh(o.dtype),w=bo(x,b,"prod",t);p=ne({inputs:{x:w},backend:t,attrs:{shape:f}}),l.push(x),l.push(w)}if(i){l.push(p);const f=ot(p.shape,c);p=ne({inputs:{x:p},backend:t,attrs:{shape:f}})}return l.forEach(f=>t.disposeIntermediateTensorInfo(f)),p}const aG={kernelName:Pl,backendName:"webgl",kernelFunc:iG};function lG(n){const{inputs:e,backend:t,attrs:s}=n,{paramsNestedSplits:o,paramsDenseValues:r,indices:i}=e,{outputRaggedRank:a}=s,l=o.map(x=>t.readSync(x.dataId)),c=o.map(x=>x.shape),u=t.readSync(r.dataId),h=t.readSync(i.dataId),[d,p,f]=rP(l,c,u,r.shape,r.dtype,h,i.shape,a),m=d.map(x=>t.makeTensorInfo([x.length],"int32",x)),g=t.makeTensorInfo(f,r.dtype,p);return m.concat([g])}const cG={kernelName:Vm,backendName:"webgl",kernelFunc:lG};function uG(n){const{inputs:e,backend:t}=n,{starts:s,limits:o,deltas:r}=e,i=t.readSync(s.dataId),a=t.readSync(o.dataId),l=t.readSync(r.dataId),[c,u]=iP(i,s.shape,s.dtype,a,o.shape,l,r.shape),h=t.makeTensorInfo([c.length],"int32",c),d=t.makeTensorInfo([u.length],s.dtype,u);return[h,d]}const hG={kernelName:Wm,backendName:"webgl",kernelFunc:uG};function dG(n){const{inputs:e,backend:t,attrs:s}=n,{shape:o,values:r,defaultValue:i,rowPartitionTensors:a}=e,{rowPartitionTypes:l}=s,c=t.readSync(o.dataId),u=t.readSync(r.dataId),h=t.readSync(i.dataId),d=a.map(g=>t.readSync(g.dataId)),p=a.map(g=>g.shape),[f,m]=aP(c,o.shape,u,r.shape,r.dtype,h,i.shape,d,p,l);return t.makeTensorInfo(f,r.dtype,m)}const pG={kernelName:Um,backendName:"webgl",kernelFunc:dG};const sw=n=>{const{backend:e,attrs:t}=n,{start:s,stop:o,step:r,dtype:i}=t,a=lP(s,o,r,i);return e.makeTensorInfo([a.length],i,a)},fG={kernelName:bh,backendName:"webgl",kernelFunc:sw};const mG="return 1.0 / x;",gG=Se({opSnippet:mG}),xG={kernelName:li,backendName:"webgl",kernelFunc:gG};const bG=hn+`
  return (x < 0.0) ? 0.0 : x;
`,yG=`
  vec4 result = x * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,wG=Se({opSnippet:bG,packedOpSnippet:yG}),CG={kernelName:ci,backendName:"webgl",kernelFunc:wG};const $G=hn+`
  return (x < 0.0) ? 0.0 : min(6.0, x);
`,vG=`
  vec4 result = min(x, vec4(6.)) * vec4(greaterThanEqual(x, vec4(0.0)));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,IG=Se({opSnippet:$G,packedOpSnippet:vG}),kG={kernelName:ui,backendName:"webgl",kernelFunc:IG};class SG{constructor(e,t,s,o,r){this.variableNames=["A"],this.outputShape=[];const[i,a,l,c]=e;this.outputShape=[i,t,s,c];const u=[o&&t>1?a-1:a,o&&s>1?l-1:l],h=[o&&t>1?t-1:t,o&&s>1?s-1:s];let d;r?d="(vec2(yRC) + vec2(0.5)) * effectiveInputOverOutputRatioRC - vec2(0.5)":d="vec2(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec2 effectiveInputOverOutputRatioRC = vec2(
          ${u[0]/h[0]},
          ${u[1]/h[1]});
      const vec2 inputShapeRC = vec2(${a}.0, ${l}.0);

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        ivec2 yRC = coords.yz;

        // Fractional source index.
        vec2 sourceFracIndexRC = ${d};

        // Compute the four integer indices.
        ivec2 sourceFloorRC = ivec2(max(sourceFracIndexRC, vec2(0.0)));
        ivec2 sourceCeilRC = ivec2(
          min(inputShapeRC - 1.0, ceil(sourceFracIndexRC)));

        float topLeft = getA(b, sourceFloorRC.x, sourceFloorRC.y, d);
        float bottomLeft = getA(b, sourceCeilRC.x, sourceFloorRC.y, d);
        float topRight = getA(b, sourceFloorRC.x, sourceCeilRC.y, d);
        float bottomRight = getA(b, sourceCeilRC.x, sourceCeilRC.y, d);

        vec2 fracRC = sourceFracIndexRC - vec2(sourceFloorRC);

        float top = topLeft + (topRight - topLeft) * fracRC.y;
        float bottom = bottomLeft + (bottomRight - bottomLeft) * fracRC.y;
        float newValue = top + (bottom - top) * fracRC.x;

        setOutput(newValue);
      }
    `}}class NG{constructor(e,t,s,o,r){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=[];const[i,a,l,c]=e;this.outputShape=[i,t,s,c];const u=[o&&t>1?a-1:a,o&&s>1?l-1:l],h=[o&&t>1?t-1:t,o&&s>1?s-1:s];let d;r?d="(vec3(yRC) + vec3(0.5)) * effectiveInputOverOutputRatioRC - vec3(0.5)":d="vec3(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec3 effectiveInputOverOutputRatioRC = vec3(
          ${u[0]/h[0]},
          ${u[1]/h[1]},
          ${u[1]/h[1]});
      const vec3 inputShapeRC = vec3(${a}.0, ${l}.0,
                                     ${l}.0);

      float getAValue(int b, int r, int c, int d) {
        return getChannel(getA(b, r, c, d), vec2(c, d));
      }

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        // Calculate values for next column in yRC.z.
        ivec3 yRC = coords.yzz + ivec3(0, 0, 1);

        // Fractional source index.
        vec3 sourceFracIndexRC = ${d};

        // Compute the four integer indices.
        ivec3 sourceFloorRC = ivec3(max(sourceFracIndexRC, vec3(0.0)));
        ivec3 sourceCeilRC = ivec3(
          min(inputShapeRC - 1.0, ceil(sourceFracIndexRC)));

        // Should we calculate next column and row elements in 2x2 packed cell.
        bool hasNextCol = d < ${c-1};
        bool hasNextRow = coords.z < ${s-1};

        // In parallel, construct four corners for all four components in
        // packed 2x2 cell.
        vec4 topLeft = vec4(
          getAValue(b, sourceFloorRC.x, sourceFloorRC.y, d),
          hasNextCol ? getAValue(b, sourceFloorRC.x, sourceFloorRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceFloorRC.x, sourceFloorRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceFloorRC.x, sourceFloorRC.z, d + 1) : 0.0);

        vec4 bottomLeft = vec4(
          getAValue(b, sourceCeilRC.x, sourceFloorRC.y, d),
          hasNextCol ? getAValue(b, sourceCeilRC.x, sourceFloorRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceCeilRC.x, sourceFloorRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceCeilRC.x, sourceFloorRC.z, d + 1) : 0.0);

        vec4 topRight = vec4(
          getAValue(b, sourceFloorRC.x, sourceCeilRC.y, d),
          hasNextCol ? getAValue(b, sourceFloorRC.x, sourceCeilRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceFloorRC.x, sourceCeilRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceFloorRC.x, sourceCeilRC.z, d + 1) : 0.0);

        vec4 bottomRight = vec4(
          getAValue(b, sourceCeilRC.x, sourceCeilRC.y, d),
          hasNextCol ? getAValue(b, sourceCeilRC.x, sourceCeilRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceCeilRC.x, sourceCeilRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceCeilRC.x, sourceCeilRC.z, d + 1) : 0.0);

        vec3 fracRC = sourceFracIndexRC - vec3(sourceFloorRC);

        vec4 top = mix(topLeft, topRight, fracRC.yyzz);
        vec4 bottom = mix(bottomLeft, bottomRight, fracRC.yyzz);
        vec4 newValue = mix(top, bottom, fracRC.x);

        setOutput(newValue);
      }
    `}}function TG(n){const{inputs:e,backend:t,attrs:s}=n,{images:o}=e,{alignCorners:r,halfPixelCenters:i,size:a}=s,[l,c]=a,u=W().getBool("WEBGL_PACK_IMAGE_OPERATIONS")?new NG(o.shape,l,c,r,i):new SG(o.shape,l,c,r,i);return t.runWebGLProgram(u,[o],"float32")}const EG={kernelName:Vl,backendName:"webgl",kernelFunc:TG};class RG{constructor(e,t,s){this.variableNames=["dy"],this.outputShape=[],this.outputShape=t;const[,o,r]=t,[,i,a]=e,l=[s&&i>1?o-1:o,s&&a>1?r-1:r],c=[s&&i>1?i-1:i,s&&a>1?a-1:a],u=l[0]/c[0],h=l[1]/c[1],d=1/u,p=1/h,f=Math.ceil(d)*2+2,m=Math.ceil(p)*2+2;this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        int r = coords[1];
        int c = coords[2];

        float accumulator = 0.0;

        const float heightScale = float(${u});
        const float widthScale = float(${h});

        const float invHeightScale = float(${d});
        const float invWidthScale = float(${p});

        const int winHeight = int(${f});
        const int winWidth = int(${m});

        // Compute bounds for where in dy we will look
        float startRLerp = floor(float(r) * invHeightScale);
        int startDyR = int(startRLerp - float(winHeight / 2));

        float startCLerp = floor(float(c) * invWidthScale);
        int startDyC = int(startCLerp - float(winWidth / 2));

        // Loop over dy
        for (int dyROffset = 0; dyROffset < winHeight; dyROffset++) {
          int dyR = dyROffset + startDyR;

          // Guard against the window exceeding the bounds of dy
          if (dyR < 0 || dyR >= ${i}) {
            continue;
          }

          for (int dyCOffset = 0; dyCOffset < winWidth; dyCOffset++) {
            int dyC = dyCOffset + startDyC;

            // Guard against the window exceeding the bounds of dy
            if (dyC < 0 || dyC >= ${a}) {
              continue;
            }

            float dxR = float(dyR) * heightScale;
            int topDxRIndex = int(floor(dxR));
            int bottomDxRIndex = int(min(ceil(dxR), ${o-1}.0));
            float dxRLerp = dxR - float(topDxRIndex);
            float inverseDxRLerp = 1.0 - dxRLerp;

            float dxC = float(dyC) * widthScale;
            int leftDxCIndex = int(floor(dxC));
            int rightDxCIndex = int(min(ceil(dxC), ${r-1}.0));
            float dxCLerp = dxC - float(leftDxCIndex);
            float inverseDxCLerp = 1.0 - dxCLerp;

            if (r == topDxRIndex && c == leftDxCIndex) {
              // topLeft
              accumulator +=
                getDy(b, dyR, dyC, d) * inverseDxRLerp * inverseDxCLerp;
            }

            if (r == topDxRIndex && c == rightDxCIndex) {
              // topRight
              accumulator += getDy(b, dyR, dyC, d) * inverseDxRLerp * dxCLerp;
            }

            if (r == bottomDxRIndex && c == leftDxCIndex) {
              // bottomLeft
              accumulator += getDy(b, dyR, dyC, d) * dxRLerp * inverseDxCLerp;
            }

            if (r == bottomDxRIndex && c == rightDxCIndex) {
              // bottomRight
              accumulator += getDy(b, dyR, dyC, d) * dxRLerp * dxCLerp;
            }
          }
        }
        // End loop over dy

        setOutput(accumulator);
      }
    `}}function DG(n){const{inputs:e,backend:t,attrs:s}=n,{images:o,dy:r}=e,{alignCorners:i}=s,a=new RG(r.shape,o.shape,i);return t.runWebGLProgram(a,[r],r.dtype)}const AG={kernelName:Ch,backendName:"webgl",kernelFunc:DG};class FG{constructor(e,t,s,o,r){this.variableNames=["A"],this.outputShape=[];const[i,a,l,c]=e;this.outputShape=[i,t,s,c];const u=[o&&t>1?a-1:a,o&&s>1?l-1:l],h=[o&&t>1?t-1:t,o&&s>1?s-1:s],d=o?"0.5":"0.0";let p;r?p="max((vec2(yRC) + vec2(0.5)) * effectiveInputOverOutputRatioRC, vec2(0.0))":p="vec2(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec2 effectiveInputOverOutputRatioRC = vec2(
          ${u[0]/h[0]},
          ${u[1]/h[1]});
      const vec2 inputShapeRC = vec2(${a}.0, ${l}.0);

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        ivec2 yRC = coords.yz;

        // Fractional source index.
        vec2 sourceFracIndexRC = ${p};

        // Compute the coordinators of nearest neighbor point.
        ivec2 sourceNearestRC = ivec2(
          min(inputShapeRC - 1.0, floor(sourceFracIndexRC + ${d})));
        float newValue = getA(b, sourceNearestRC.x, sourceNearestRC.y, d);

        setOutput(newValue);
      }
    `}}class OG{constructor(e,t,s,o,r){this.variableNames=["A"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=[];const[i,a,l,c]=e;this.outputShape=[i,t,s,c];const u=[o&&t>1?a-1:a,o&&s>1?l-1:l],h=[o&&t>1?t-1:t,o&&s>1?s-1:s],d=o?"0.5":"0.0";let p;r?p="max((vec3(yRC) + vec3(0.5)) * effectiveInputOverOutputRatioRC, vec3(0.0))":p="vec3(yRC) * effectiveInputOverOutputRatioRC",this.userCode=`
      const vec3 effectiveInputOverOutputRatioRC = vec3(
          ${u[0]/h[0]},
          ${u[1]/h[1]},
          ${u[1]/h[1]});
      const vec3 inputShapeRC = vec3(${a}.0, ${l}.0,
                                     ${l}.0);

      float getAValue(int b, int r, int c, int d) {
        return getChannel(getA(b, r, c, d), vec2(c, d));
      }

      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        // Calculate values for next column in yRC.z.
        ivec3 yRC = coords.yzz + ivec3(0, 0, 1);

        // Fractional source index.
        vec3 sourceFracIndexRC = ${p};

        // Compute the coordinators of nearest neighbor point.
        ivec3 sourceNearestRC = ivec3(
          min(inputShapeRC - 1.0, floor(sourceFracIndexRC + ${d})));

        // Should we calculate next column and row elements in 2x2 packed cell.
        bool hasNextCol = d < ${c-1};
        bool hasNextRow = coords.z < ${s-1};

        vec4 newValue = vec4(
          getAValue(b, sourceNearestRC.x, sourceNearestRC.y, d),
          hasNextCol ? getAValue(b, sourceNearestRC.x, sourceNearestRC.y, d + 1)
                     : 0.0,
          hasNextRow ? getAValue(b, sourceNearestRC.x, sourceNearestRC.z, d)
                     : 0.0,
          (hasNextRow && hasNextCol) ?
            getAValue(b, sourceNearestRC.x, sourceNearestRC.z, d + 1) : 0.0);

        setOutput(newValue);
      }
    `}}function _G(n){const{inputs:e,backend:t,attrs:s}=n,{images:o}=e,{alignCorners:r,halfPixelCenters:i,size:a}=s,[l,c]=a,u=W().getBool("WEBGL_PACK_IMAGE_OPERATIONS")?new OG(o.shape,l,c,r,i):new FG(o.shape,l,c,r,i);return t.runWebGLProgram(u,[o],o.dtype)}const LG={kernelName:zl,backendName:"webgl",kernelFunc:_G};class MG{constructor(e,t,s){this.variableNames=["dy"],this.outputShape=[],this.outputShape=t;const[,o,r]=t,[,i,a]=e,l=[s&&i>1?o-1:o,s&&a>1?r-1:r],c=[s&&i>1?i-1:i,s&&a>1?a-1:a],u=l[0]/c[0],h=l[1]/c[1],d=1/u,p=1/h,f=Math.ceil(d)*2+2,m=Math.ceil(p)*2+2;this.userCode=`
      void main() {
        ivec4 coords = getOutputCoords();
        int b = coords[0];
        int d = coords[3];
        int r = coords[1];
        int c = coords[2];

        float accumulator = 0.0;

        const float heightScale = float(${u});
        const float widthScale = float(${h});

        const float invHeightScale = float(${d});
        const float invWidthScale = float(${p});

        const int winHeight = int(${f});
        const int winWidth = int(${m});

        // Compute bounds for where in dy we will look
        float startRLerp = floor(float(r) * invHeightScale);
        int startDyR = int(floor(startRLerp - float(winHeight / 2)));

        float startCLerp = floor(float(c) * invWidthScale);
        int startDyC = int(floor(startCLerp - float(winWidth / 2)));

        // Loop over dy
        for (int dyROffset = 0; dyROffset < winHeight; dyROffset++) {
          int dyR = dyROffset + startDyR;

          // Guard against the window exceeding the bounds of dy
          if (dyR < 0 || dyR >= ${i}) {
            continue;
          }

          for (int dyCOffset = 0; dyCOffset < winWidth; dyCOffset++) {
            int dyC = dyCOffset + startDyC;

            // Guard against the window exceeding the bounds of dy
            if (dyC < 0 || dyC >= ${a}) {
              continue;
            }

            float sourceFracRow =
              float(${l[0]}) *
                (float(dyR) / float(${c[0]}));

            float sourceFracCol =
                float(${l[1]}) *
                  (float(dyC) / float(${c[1]}));

            int sourceNearestRow = int(min(
                float(int(${o}) - 1),
                ${s} ? float(round(sourceFracRow)) :
                                  float(floor(sourceFracRow))));

            int sourceNearestCol = int(min(
                float(int(${r}) - 1),
                ${s} ? float(round(sourceFracCol)) :
                                  float(floor(sourceFracCol))));

            if (r == sourceNearestRow && c == sourceNearestCol) {
              accumulator += getDy(b, dyR, dyC, d);
            }
          }
        }
        // End loop over dy

        setOutput(accumulator);
      }
    `}}function PG(n){const{inputs:e,backend:t,attrs:s}=n,{images:o,dy:r}=e,{alignCorners:i}=s,a=new MG(r.shape,o.shape,i);return t.runWebGLProgram(a,[r],r.dtype)}const BG={kernelName:wh,backendName:"webgl",kernelFunc:PG};class zG{constructor(e,t){this.variableNames=["x"];const s=e.length;if(s>4)throw new Error(`WebGL backend: Reverse of rank-${s} tensor is not yet supported`);if(this.outputShape=e,s===1){this.userCode=`
        void main() {
          int coord = getOutputCoords();
          setOutput(getX(${e[0]} - coord - 1));
        }
      `;return}const o=a=>t.indexOf(a)!==-1&&e[a]!==1?`${e[a]} - coords[${a}] - 1`:`coords[${a}]`,r=e.map((a,l)=>o(l)).join(","),i=_e(s);this.userCode=`
      void main() {
        ${i} coords = getOutputCoords();
        setOutput(getX(${r}));
      }
    `}}class VG{constructor(e,t){this.variableNames=["x"],this.packedInputs=!0,this.packedOutput=!0;const s=e.length;if(s>4)throw new Error(`WebGL backend: Reverse of rank-${s} tensor is not yet supported`);this.outputShape=e;const o=Rt("rc",s),r=`${o[s-1]} + 1 < ${this.outputShape[s-1]}`,i=`${o[s-2]} + 1 < ${this.outputShape[s-2]}`,a=_e(s);s===1?this.userCode=`
        void main(){
          int rc = getOutputCoords();
          vec4 result = vec4(0.);
          result.r = getChannel(getX(${e[0]} - rc - 1),
            ${e[0]} - rc - 1);
          if(${r}){
              result.g = getChannel(getX(${e[0]} - (rc  + 1) - 1),
                ${e[0]} - (rc  + 1) - 1);
          }
          setOutput(result);
        }
      `:this.userCode=`
        void main() {
          ${a} rc = getOutputCoords();
          vec4 result = vec4(0.);
          result.r = ${l(o.slice())};
          if(${r}){
            result.g = ${c(o.slice())};
          }
          if(${i}) {
            result.b = ${u(o.slice())};
            if(${r}) {
              result.a = ${h(o.slice())};
            }
          }
          setOutput(result);
        }
    `;function l(f){return d(f)}function c(f){return f[s-1]="("+f[s-1]+" + 1)",d(f)}function u(f){return f[s-2]="("+f[s-2]+" + 1)",d(f)}function h(f){return f[s-1]="("+f[s-1]+" + 1)",f[s-2]="("+f[s-2]+" + 1)",d(f)}function d(f){const m=e.map((b,w)=>p(w,f)),g=m.join(","),x=m.slice(-2).join(",");return`getChannel(getX(${g}), vec2(${x}))`}function p(f,m){return t.indexOf(f)!==-1&&e[f]!==1?`${e[f]} - ${m[f]} - 1`:`${m[f]}`}}}function WG(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{dims:r}=s,i=o.shape.length,a=Ce(r,o.shape);if(i===0)return jt({inputs:{x:o},backend:t});const l=W().getBool("WEBGL_PACK_ARRAY_OPERATIONS")?new VG(o.shape,a):new zG(o.shape,a);return t.runWebGLProgram(l,[o],o.dtype)}const UG={kernelName:Wl,backendName:"webgl",kernelFunc:WG};class GG{constructor(e,t){this.variableNames=["Image"],this.outputShape=[],this.customUniforms=[{name:"params",type:"vec4"}];const s=e[1],o=e[2];this.outputShape=e;let r="";typeof t=="number"?r=`float outputValue = ${t.toFixed(2)};`:r=`
        vec3 fill = vec3(${t.join(",")});
        float outputValue = fill[coords[3]];`,this.userCode=`
        void main() {
          ivec4 coords = getOutputCoords();
          int x = coords[2];
          int y = coords[1];
          float coordXFloat = (float(x) - params[0]) * params[3] -
            (float(y) - params[1]) * params[2];
          float coordYFloat = (float(x) - params[0]) * params[2] +
            (float(y) - params[1]) * params[3];
          int coordX = int(round(coordXFloat + params[0]));
          int coordY = int(round(coordYFloat + params[1]));
          ${r}
          if(coordX >= 0 && coordX < ${o} && coordY >= 0 && coordY < ${s}) {
            outputValue = getImage(coords[0], coordY, coordX, coords[3]);
          }
          setOutput(outputValue);
        }
    `}}const HG={kernelName:Th,backendName:"webgl",kernelFunc:({inputs:n,attrs:e,backend:t})=>{const{image:s}=n,{radians:o,fillValue:r,center:i}=e,a=t,l=new GG(s.shape,r),[c,u]=dd(i,s.shape[1],s.shape[2]),h=[[c,u,Math.sin(o),Math.cos(o)]];return a.runWebGLProgram(l,[s],s.dtype,h)}};const jG=`
  // OpenGL ES does not support round function.
  // The algorithm is based on banker's rounding.
  float base = floor(x);
  if ((x - base) < 0.5) {
    return floor(x);
  } else if ((x - base) > 0.5) {
    return ceil(x);
  } else {
    if (mod(base, 2.0) == 0.0) {
      return base;
    } else {
      return base + 1.0;
    }
  }
`,qG=Se({opSnippet:jG}),KG={kernelName:hi,backendName:"webgl",kernelFunc:qG};const XG="return inversesqrt(x);",YG=Se({opSnippet:XG,cpuKernelImpl:cP}),ZG={kernelName:di,backendName:"webgl",kernelFunc:YG};class wp{constructor(e,t,s,o,r,i,a=!0,l=!1){this.variableNames=["updates","indices","defaultValue"],this.outputShape=i;const c=_e(r.length),u=_e(i.length);let h="";s===1?h="i":s===2&&(h="i, j");const d=`getIndices(${h})`;let p="";o===1?p="i":o===2&&(p="i, coords[1]");const f=`getUpdates(${p})`;let m="";l&&(m="coords[0], coords[1]");const g=`getDefaultValue(${m})`,x=t>1?"strides[j]":"strides";this.userCode=`
        ${c} strides = ${c}(${r});

        void main() {
          ${u} coords = getOutputCoords();
          float sum = 0.0;
          bool found = false;
          for (int i = 0; i < ${e}; i++) {
            int flattenedIndex = 0;
            for (int j = 0; j < ${t}; j++) {
              int index = round(${d});
              flattenedIndex += index * ${x};
            }
            if (flattenedIndex == coords[0]) {
              sum += ${f};
              found = true;
            }
          }
          setOutput(mix(${g}, sum, float(found)));
        }
      `}}class JG{constructor(e,t,s,o,r,i,a=!0,l=!1){this.variableNames=["updates","indices","defaultValue"],this.packedInputs=!0,this.packedOutput=!0,this.outputShape=i;const c=_e(r.length),u=_e(i.length);let h="";s===1?h="i":s===2&&(h="i, j");const d=`getIndices(${h})`;let p="";o===1?p="i":o===2&&(p="i, coords[1]");const f=`getUpdates(${p})`;let m="";l&&(m="coords[0], coords[1]");const g=`getDefaultValue(${m})`,x=t>1?"strides[j]":"strides",b=t>1?"strides[j + 1]":"strides";this.userCode=`
        ${c} strides = ${c}(${r});

        void main() {
          ${u} coords = getOutputCoords();
          vec4 sum = vec4(0.);
          vec4 found = vec4(0.);
          for (int i = 0; i < ${e}; i+=2) {
            ivec2 flattenedIndex = ivec2(0);
            for (int j = 0; j < ${t}; j+=2) {
              ivec4 index = round(${d});
              flattenedIndex += index.xz * ${x};
              if (j + 1 < ${t}) {
                flattenedIndex += index.yw * ${b};
              }
            }
            if (flattenedIndex[0] == coords[0] || flattenedIndex[1] == coords[0] ||
                flattenedIndex[0] == coords[0] + 1 || flattenedIndex[1] == coords[0] + 1) {
              vec4 updVals = ${f};
              if (flattenedIndex[0] == coords[0]) {
                sum.xy += updVals.xy;
                found.xy = vec2(1.);
              } else if (flattenedIndex[0] == coords[0] + 1) {
                sum.zw += updVals.xy;
                found.zw = vec2(1.);
              }
              if (flattenedIndex[1] == coords[0]) {
                sum.xy += updVals.zw;
                found.xy = vec2(1.);
              } else if (flattenedIndex[1] == coords[0] + 1) {
                sum.zw += updVals.zw;
                found.zw = vec2(1.);
              }
            }
          }
          setOutput(mix(${g}, sum, found));
        }
      `}}function QG(n){const{inputs:e,backend:t,attrs:s}=n,{indices:o,updates:r}=e,{shape:i}=s,{sliceRank:a,numUpdates:l,sliceSize:c,strides:u,outputSize:h}=ho(r,o,i),d=[h/c,c];if(h===0)return t.makeTensorInfo(i,o.dtype);const p=ne({inputs:{x:o},backend:t,attrs:{shape:[l,a]}}),f=ne({inputs:{x:r},backend:t,attrs:{shape:[l,c]}}),m=t.makeTensorInfo([],"float32",new Float32Array([0]));let g;W().getBool("WEBGL_PACK")?g=new JG(l,a,p.shape.length,f.shape.length,u,d):g=new wp(l,a,p.shape.length,f.shape.length,u,d);const x=t.runWebGLProgram(g,[f,p,m],f.dtype),b=ne({inputs:{x},backend:t,attrs:{shape:i}});return t.disposeIntermediateTensorInfo(p),t.disposeIntermediateTensorInfo(f),t.disposeIntermediateTensorInfo(x),t.disposeIntermediateTensorInfo(m),b}const eH={kernelName:Gm,backendName:"webgl",kernelFunc:QG};class tH{constructor(e,t,s,o){this.variableNames=["sortedSequence","values"],this.customUniforms=[{name:"numInputs",type:"int"}],this.outputShape=[e,s];const r="while (left < right) {",i=`for (int i = 0; i < ${Math.ceil(Math.log2(t+1))}; ++i) { if (left >= right) break;`,a=W().getNumber("WEBGL_VERSION")===2?r:i,l=o==="left"?"<":"<=";this.userCode=`
       int findBound(int batch, float value) {
         int left = 0;
         int right = numInputs;
         int mid;
         ${a}
           mid = (left + right) / 2;
           if (getSortedSequence(batch, mid) ${l} value) {
             left = mid + 1;
           } else {
             right = mid;
           }
         }
         return right;
       }

       void main() {
         ivec2 coords = getOutputCoords();
         int batch = coords[0];
         int valueIndex = coords[1];

         float value = getValues(batch, valueIndex);

         setOutput(float(findBound(batch, value)));
       }
     `}}function nH(n){const{inputs:e,backend:t,attrs:s}=n,{sortedSequence:o,values:r}=e,{side:i}=s,a=new tH(o.shape[0],o.shape[1],r.shape[1],i),l=[[o.shape[1]]];return t.runWebGLProgram(a,[o,r],"int32",l)}const sH={kernelName:jm,backendName:"webgl",kernelFunc:nH};class oH{constructor(e,t,s){this.variableNames=["c","a","b"],this.outputShape=t;let o,r;if(s>4)throw Error(`Where for rank ${s} is not yet supported`);if(s===1)r="resRC",o="resRC";else{const a=["resRC.x","resRC.y","resRC.z","resRC.w"],l=[],c=[];for(let u=0;u<t.length;u++)c.push(`${a[u]}`),u<e&&l.push(`${a[u]}`);o=l.join(),r=c.join()}const i=_e(s);this.userCode=`
      void main() {
        ${i} resRC = getOutputCoords();
        float cVal = getC(${o});
        if (cVal >= 1.0) {
          setOutput(getA(${r}));
        } else {
          setOutput(getB(${r}));
        }
      }
    `}}function rH(n){const{inputs:e,backend:t}=n,{condition:s,t:o,e:r}=e,i=new oH(s.shape.length,o.shape,o.shape.length);return t.runWebGLProgram(i,[s,o,r],Gt(o.dtype,r.dtype))}const iH={kernelName:Ul,backendName:"webgl",kernelFunc:rH};const aH=`
  // Stable and Attracting Fixed Point (0, 1) for Normalized Weights.
  // see: https://arxiv.org/abs/1706.02515
  float scaleAlpha = ${ac};
  float scale = ${lc};
  return (x >= 0.0) ? scale * x : scaleAlpha * (exp(x) - 1.0);
`,lH=Se({opSnippet:aH}),cH={kernelName:pi,backendName:"webgl",kernelFunc:lH};const uH=er+`
  return 1.0 / (1.0 + exp(-1.0 * x));
`,hH=`
  vec4 result = 1.0 / (1.0 + exp(-1.0 * x));
  bvec4 isNaN = isnan(x);

  result.r = isNaN.r ? x.r : result.r;
  result.g = isNaN.g ? x.g : result.g;
  result.b = isNaN.b ? x.b : result.b;
  result.a = isNaN.a ? x.a : result.a;

  return result;
`,dH=Se({opSnippet:uH,packedOpSnippet:hH,cpuKernelImpl:hP}),pH={kernelName:xi,backendName:"webgl",kernelFunc:dH};const fH=`
  if (isnan(x)) { return 0.0; }
  return sign(x);
`,mH=Se({opSnippet:fH}),gH={kernelName:gi,backendName:"webgl",kernelFunc:mH};const xH=er+`
  return sin(x);
`,bH=`
  vec4 result = sin(x);
  bvec4 isNaN = isnan(x);
  ${xo}
  return result;
`,yH=Se({opSnippet:xH,packedOpSnippet:bH}),wH={kernelName:fi,backendName:"webgl",kernelFunc:yH};const CH=`
  float e2x = exp(x);
  return (e2x - 1.0 / e2x) / 2.0;
`,$H=Se({opSnippet:CH}),vH={kernelName:mi,backendName:"webgl",kernelFunc:$H};const IH=`
  float epsilon = 1.1920928955078125e-7;
  float threshold = log(epsilon) + 2.0;

  bool too_large = x > -threshold;
  bool too_small = x < threshold;

  float result;
  float exp_x = exp(x);

  if (too_large){
    result = x;
  }
  else if (too_small){
    result = exp_x;
  }
  else{
    result = log(exp_x + 1.0);
  }
  return result;
`,kH=Se({opSnippet:IH}),SH={kernelName:bi,backendName:"webgl",kernelFunc:kH};const NH=n=>{const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{blockShape:r,paddings:i}=s;k(o.shape.length<=4,()=>"spaceToBatchND for rank > 4 with a WebGL backend not implemented yet");const a=r.reduce((x,b)=>x*b),l=[[0,0]];l.push(...i);for(let x=1+r.length;x<o.shape.length;++x)l.push([0,0]);const c=[],u=nw({inputs:{x:o},backend:t,attrs:{paddings:l,constantValue:0}}),h=Fi(u.shape,r,a,!1),d=Oi(h.length,r.length,!1),p=_i(u.shape,r,a,!1),f=ne({inputs:{x:u},backend:t,attrs:{shape:h}}),m=At({inputs:{x:f},backend:t,attrs:{perm:d}}),g=ne({inputs:{x:m},backend:t,attrs:{shape:p}});return c.push(u),c.push(f),c.push(m),c.forEach(x=>t.disposeIntermediateTensorInfo(x)),g},TH={kernelName:jl,backendName:"webgl",kernelFunc:NH};function EH(n){const{inputs:e,backend:t}=n,{indices:s,values:o,denseShape:r,defaultValue:i}=e;if(r.shape.length!==1)throw new Error(`Dense shape must be a vector, saw:
         ${r.shape}`);if(s.shape.length!==2)throw new Error(`Indices must be a matrix, saw:
         ${s.shape}`);if(o.shape.length!==1)throw new Error(`Values must be a vector, saw:
         ${o.shape}`);if(i.shape.length!==0)throw new Error(`Default value must be a scalar, saw:
        ${i.shape}`);const a=t.readSync(s.dataId),l=t.readSync(o.dataId),c=t.readSync(r.dataId),u=t.readSync(i.dataId)[0],[h,d,p,f,m]=pP(a,s.shape,s.dtype,l,o.dtype,c,u);return[t.makeTensorInfo(d,s.dtype,h),t.makeTensorInfo([d[0]],o.dtype,p),t.makeTensorInfo([f.length],"bool",new Uint8Array(f.map(g=>Number(g)))),t.makeTensorInfo([m.length],s.dtype,new Int32Array(m))]}const RH={kernelName:qm,backendName:"webgl",kernelFunc:EH};function DH(n){const{inputs:e,backend:t}=n,{inputIndices:s,inputShape:o,newShape:r}=e;if(s.shape.length!==2)throw new Error(`Input indices should be a matrix but received shape ${s.shape}`);if(o.shape.length!==1)throw new Error(`Input shape should be a vector but received shape ${o.shape}`);if(r.shape.length!==1)throw new Error(`Target shape should be a vector but received shape ${r.shape}`);const i=Array.from(t.readSync(o.dataId)),a=t.readSync(s.dataId),l=Array.from(t.readSync(r.dataId)),[c,u,h]=fP(a,s.shape,s.dtype,i,l);return[t.makeTensorInfo(u,s.dtype,c),t.makeTensorInfo([h.length],r.dtype,new Int32Array(h))]}const AH={kernelName:Km,backendName:"webgl",kernelFunc:DH};function FH(n){const{inputs:e,backend:t}=n,{data:s,indices:o,segmentIds:r}=e;if(s.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(o.shape.length!==1)throw new Error(`Indices should be a vector but received shape
              ${o.shape}`);if(r.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
              ${r.shape}`);const i=t.readSync(s.dataId),a=t.readSync(o.dataId),l=t.readSync(r.dataId),[c,u]=Ny(i,s.shape,s.dtype,a,l,!0);return t.makeTensorInfo(u,s.dtype,c)}const OH={kernelName:Xm,backendName:"webgl",kernelFunc:FH};function _H(n){const{inputs:e,backend:t}=n,{data:s,indices:o,segmentIds:r}=e;if(s.shape.length<1)throw new Error("Data should be at least 1 dimensional but received scalar");if(o.shape.length!==1)throw new Error(`Indices should be a vector but received shape
             ${o.shape}`);if(r.shape.length!==1)throw new Error(`Segment ids should be a vector but received shape
             ${r.shape}`);const i=t.readSync(s.dataId),a=t.readSync(o.dataId),l=t.readSync(r.dataId),[c,u]=Ny(i,s.shape,s.dtype,a,l);return t.makeTensorInfo(u,s.dtype,c)}const LH={kernelName:Ym,backendName:"webgl",kernelFunc:_H};function MH(n){const{inputs:e,backend:t,attrs:s}=n,{sparseIndices:o,sparseValues:r,defaultValue:i}=e,{outputShape:a}=s,{sliceRank:l,numUpdates:c,sliceSize:u,strides:h,outputSize:d}=ho(r,o,a),p=!1;if(r.dtype==="string"){const x=t.bufferSync(o),b=t.bufferSync(r),w=gs(t.readSync(i.dataId)[0]),y=uP(x,b,a,d,u,c,l,h,w,p);return t.makeTensorInfo(a,y.dtype,y.values)}const f=new wp(c,l,o.shape.length,r.shape.length,h,[d,1],p),m=t.runWebGLProgram(f,[r,o,i],r.dtype),g=ne({inputs:{x:m},backend:t,attrs:{shape:a}});return t.disposeIntermediateTensorInfo(m),g}const PH={kernelName:Zm,backendName:"webgl",kernelFunc:MH};function BH(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{numOrSizeSplits:r,axis:i}=s,a=Ce(i,o.shape)[0],l=Nd(o,r,a),c=o.shape.length,u=new Array(c).fill(0),h=o.shape.slice();return l.map(d=>{const p=[...h];p[a]=d;const f=tr({inputs:{x:o},backend:t,attrs:{begin:u,size:p}});return u[a]+=d,f})}const zH={kernelName:ql,backendName:"webgl",kernelFunc:BH};const mm="return sqrt(x);",VH=Se({opSnippet:mm,packedOpSnippet:mm,cpuKernelImpl:mP}),WH={kernelName:yi,backendName:"webgl",kernelFunc:VH};const UH="return x * x;",GH=Se({opSnippet:UH}),HH={kernelName:$h,backendName:"webgl",kernelFunc:GH};const gm="return (a - b) * (a - b);",jH=Ct({opSnippet:gm,packedOpSnippet:gm}),qH={kernelName:wi,backendName:"webgl",kernelFunc:jH};function KH(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e;if(o.dtype!=="string")throw new Error("Input must be of datatype string");const r=t.readSync(o.dataId),i=Jn(r),a=gP(i,"string",s);return t.makeTensorInfo(o.shape,"string",a)}const XH={kernelName:vh,backendName:"webgl",kernelFunc:KH};function YH({inputs:n,attrs:e,backend:t}){const{x:s}=n,o=hn+`
    return x > 0.0 ? 1.0 : float(${e.alpha});
  `,r=new Dn(s.shape,o);return t.runWebGLProgram(r,[s],s.dtype)}const ZH={kernelName:ki,backendName:"webgl",kernelFunc:YH};class JH{constructor(e,t,s){this.variableNames=["x"],this.outputShape=s;const o=s.length,r=_e(s.length),i=_e(s.length);let a="";if(o===1)a="coords * strides + begin";else{let l=0;a=s.map((c,u)=>(l++,s.length===1?`coords * strides[${u}] + begin[${u}]`:`coords[${l-1}] * strides[${u}] + begin[${u}]`)).join(",")}this.userCode=`
      ${r} begin = ${r}(${e});
      ${r} strides = ${r}(${t});

      void main() {
        ${i} coords = getOutputCoords();
        setOutput(getX(${a}));
      }
    `}}function QH(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{begin:r,end:i,strides:a,beginMask:l,endMask:c,ellipsisMask:u,newAxisMask:h,shrinkAxisMask:d}=s,{finalShapeSparse:p,finalShape:f,isIdentity:m,sliceDim0:g,isSimpleSlice:x,begin:b,end:w,strides:y}=gx(o.shape,r,i,a,l,c,u,h,d);let C;if(m)C=ne({inputs:{x:o},backend:t,attrs:{shape:f}});else if(g||x){k(o.shape.length>=1,()=>`Input must have rank at least 1, got: ${o.shape.length}`);const N=px(b,w,y),T=tr({inputs:{x:o},backend:t,attrs:{begin:b,size:N}});C=ne({inputs:{x:T},backend:t,attrs:{shape:f}}),t.disposeIntermediateTensorInfo(T)}else if(t.shouldExecuteOnCPU([o])){const T=t.readSync(o.dataId),S=we(o.shape,o.dtype,T),I=xP(p,S,y,b);C=t.makeTensorInfo(f,o.dtype,I.values)}else{const T=new JH(b,y,p);C=t.runWebGLProgram(T,[o],o.dtype)}const v=ne({inputs:{x:C},backend:t,attrs:{shape:f}});return t.disposeIntermediateTensorInfo(C),v}const ej={kernelName:Ih,backendName:"webgl",kernelFunc:QH};function tj(n){const{inputs:e,backend:t,attrs:s}=n,{separator:o,nGramWidths:r,leftPad:i,rightPad:a,padWidth:l,preserveShortSequences:c}=s,{data:u,dataSplits:h}=e,d=t.readSync(u.dataId),p=t.readSync(h.dataId),[f,m]=bP(d,p,o,r,i,a,l,c);return[t.makeTensorInfo([f.length],"string",f),t.makeTensorInfo(h.shape,"int32",m)]}const nj={kernelName:Jm,backendName:"webgl",kernelFunc:tj};function sj(n){const{inputs:e,backend:t,attrs:s}=n,{skipEmpty:o}=s,{input:r,delimiter:i}=e;if(r.dtype!=="string")throw new Error("Input must be of datatype string");if(r.shape.length!==1)throw new Error(`Input must be a vector, got shape: ${r.shape}`);if(i.shape.length!==0)throw new Error(`Delimiter must be a scalar, got shape: ${i.shape}`);const a=t.readSync(r.dataId),l=t.readSync(i.dataId)[0],[c,u,h]=yP(a,l,o),d=u.length;return[t.makeTensorInfo([d,2],"int32",c),t.makeTensorInfo([d],"string",u),t.makeTensorInfo([2],"int32",new Int32Array(h))]}const oj={kernelName:Qm,backendName:"webgl",kernelFunc:sj};function rj(n){const{inputs:e,backend:t,attrs:s}=n,{numBuckets:o}=s,{input:r}=e;if(r.dtype!=="string")throw new Error("Input must be of datatype string");if(o<=0)throw new Error("Number of buckets must be at least 1");const i=t.readSync(r.dataId),a=wP(i,o);return t.makeTensorInfo(r.shape,"int32",a)}const ij={kernelName:eg,backendName:"webgl",kernelFunc:rj};const aj="return tan(x);",lj=Se({opSnippet:aj}),cj={kernelName:$i,backendName:"webgl",kernelFunc:lj};const uj=`
  float e2x = exp(-2.0 * abs(x));
  return sign(x) * (1.0 - e2x) / (1.0 + e2x);
`,hj=Se({opSnippet:uj}),dj={kernelName:vi,backendName:"webgl",kernelFunc:hj};function pj(n){const{inputs:e,backend:t,attrs:s}=n,{tensor:o,indices:r,updates:i}=e,{sliceRank:a,numUpdates:l,sliceSize:c,strides:u,outputSize:h}=ho(i,r,o.shape),d=[h/c,c];if(h===0)return t.makeTensorInfo(o.shape,r.dtype);const p=ne({inputs:{x:r},backend:t,attrs:{shape:[l,a]}}),f=ne({inputs:{x:i},backend:t,attrs:{shape:[l,c]}}),m=ne({inputs:{x:o},backend:t,attrs:{shape:d}}),g=new wp(l,a,p.shape.length,f.shape.length,u,d,!1,!0),x=t.runWebGLProgram(g,[f,p,m],m.dtype),b=ne({inputs:{x},backend:t,attrs:{shape:o.shape}});return t.disposeIntermediateTensorInfo(p),t.disposeIntermediateTensorInfo(f),t.disposeIntermediateTensorInfo(m),t.disposeIntermediateTensorInfo(x),b}const fj={kernelName:Hm,backendName:"webgl",kernelFunc:pj};class mj{constructor(e,t){this.variableNames=["A"];const s=new Array(e.length);for(let i=0;i<s.length;i++)s[i]=e[i]*t[i];this.outputShape=s,this.rank=s.length;const o=_e(this.rank),r=gj(e);this.userCode=`
      void main() {
        ${o} resRC = getOutputCoords();
        setOutput(getA(${r}));
      }
    `}}function gj(n){const e=n.length;if(e>5)throw Error(`Tile for rank ${e} is not yet supported`);if(e===1)return`imod(resRC, ${n[0]})`;const t=["resRC.x","resRC.y","resRC.z","resRC.w","resRC.u"],s=[];for(let o=0;o<n.length;o++)s.push(`imod(${t[o]}, ${n[o]})`);return s.join()}function ow(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{reps:r}=s;if(o.dtype==="string"||o.shape.length>5){const l=t.readSync(o.dataId),c=o.dtype==="string"?l.map(d=>gs(d)):l,u=we(o.shape,o.dtype,c),h=$P(u,r);return t.makeTensorInfo(h.shape,h.dtype,h.values)}const i=new mj(o.shape,r);return t.runWebGLProgram(i,[o],o.dtype)}const xj={kernelName:Ii,backendName:"webgl",kernelFunc:ow};class bj{constructor(e){this.variableNames=["x","indices"],this.customUniforms=[{name:"n",type:"int"},{name:"firstPass",type:"int"},{name:"negativeInf",type:"float"},{name:"dir",type:"int"},{name:"inc",type:"int"}],this.outputShape=e,this.userCode=`
       void main() {
         ivec2 coords = getOutputCoords();
         int batch = coords[0];
         int elemIdx = coords[1];

         // We compare elements pair-wise within a group of size 2 * inc.
         // The comparing rule for each group alternates between ascending
         // and descending. Within each group, we compare each pair at
         // positions i and i+inc. To decide whether an element at position i
         // is x0 or x1, we mod it by 2 * inc, if the result is smaller than
         // inc, it is in the first half of the group, we denote it as x0,
         // otherwise we denote it as x1.
         // For example, as shown in the Bitonic top K paper referenced above,
         // Figure5(a) shows that element[1] is in the
         // second half of the group when group size is 2, but it is in the
         // first half of the group when group size is 4.

         bool isFirstInPair = imod(elemIdx, 2 * inc) < inc;
         int i = isFirstInPair ? elemIdx : elemIdx - inc;

         int i0 = firstPass == 1 ? i : int(getIndices(batch, i));
         int i1 = firstPass == 1 ? i + inc : int(getIndices(batch, i + inc));
         float x0 = i0 < n ? getX(batch, i0) : negativeInf;
         float x1 = i1 < n ? getX(batch, i1) : negativeInf;

         // Denotes which direction indices are in (ascending or descending).
         bool reverse = imod(elemIdx, 2 * dir) >= dir;
         bool isGreater = x0 > x1 || (x0 == x1 && i1 > i0);
         if (reverse == isGreater) { // Elements in opposite order of direction
           int iTemp = i0;
           i0 = i1;
           i1 = iTemp;
         }
         if (isFirstInPair) {
            setOutput(float(i0));
         } else {
            setOutput(float(i1));
         }
       }
     `}}class yj{constructor(e){this.variableNames=["x","indices"],this.customUniforms=[{name:"n",type:"int"},{name:"firstPass",type:"int"},{name:"k",type:"int"}],this.outputShape=e,this.userCode=`
    void main() {
         // Takes max of indices (0, k), (1, k + 1), (2, k + 2) ...
         ivec2 coords = getOutputCoords();
         int batch = coords[0];
         int elemIdx = coords[1];

         // The output size is half of the previous size.
         // If the previous sequence is | | | | _ _ _ _  | | | |  _ _ _ _ (k=4),
         // we only need to output the indices at positions |, the indices at
         // positions _ can be thrown away, see Figure5(b) After Phase 2
         // (Merge phase) in the Bitonic Top K paper referenced above.
         // For example, the paper shows we only need to output the orange bars.
         // The output sequence should look like this | | | | | | | |.
         // Because the sequence is halved, to map the output index back
         // to the previous sequence to find the corresponding value,
         // we need to double the index. When we double the index,
         // we basically interpolate a position, so 2i looks like
         // | _ | _ | _ | _ | _ | _ | _. We move the | to the first k position
         // of each 2k positions by - elemIdx % k. E.g. for output at
         // index 4,5,6,7, we want to get the corresponding element at
         // original index 8,9,10,11, for output at index 8,9,10,11,
         // we want to get the corresponding element at original index
         // 16,17,18,19, so on and so forth.

         int i = elemIdx < k ? elemIdx : (elemIdx * 2 - imod(elemIdx, k));
         int i0 = firstPass == 1 ? i : int(getIndices(batch, i));
         int i1 = firstPass == 1 ? i + k : int(getIndices(batch, i + k));

         float x0 = getX(batch, i0);
         float x1 = i1 < n ? getX(batch, i1) : x0;

         setOutput(x0 >= x1 ? float(i0) : float(i1));
       }
     `}}function _s(n,e){e!==null&&n.disposeIntermediateTensorInfo(e)}function xm(n){let e=1;for(;e<n;)e*=2;return e}function wj(n){const{inputs:e,backend:t,attrs:s}=n,{x:o}=e,{k:r,sorted:i}=s,a=W().getNumber("TOPK_LAST_DIM_CPU_HANDOFF_SIZE_THRESHOLD"),l=W().getNumber("TOPK_K_CPU_HANDOFF_THRESHOLD"),c=o.shape,u=c[c.length-1];if(t.shouldExecuteOnCPU([o])||u<a||r>l){const I=t.readSync(o.dataId),[$,R]=vP(I,c,o.dtype,r,i);return[t.makeTensorInfo($.shape,$.dtype,$.values),t.makeTensorInfo(R.shape,R.dtype,R.values)]}if(r===0)return c[c.length-1]=0,[t.makeTensorInfo(c,o.dtype,[]),t.makeTensorInfo(c,"int32",[])];if(u===1)return[o,Yi({attrs:{shape:c,dtype:"int32",value:0},backend:t})];const h=t.texData.get(o.dataId),d=h!==null&&h.isPacked,p=d?t.unpackTensor(o):o,m=q(c)/u,g=ne({inputs:{x:p},attrs:{shape:[m,u]},backend:t});d&&_s(t,p);const x=xm(r),b=xm(u);let w=null;const y=()=>w===null?[g,g]:[g,w],C=(I,$,R)=>{const O=y(),P=new bj(R),z=[[u],[w===null?1:0],[Number.NEGATIVE_INFINITY],[I],[$]],H=w;w=t.runWebGLProgram(P,O,"int32",z),_s(t,H)};for(let I=1;I<x;I*=2){const $=I*2;for(let R=I;R>=1;R/=2)C($,R,[m,b])}for(let I=b;I>x;I/=2){const $=y(),R=new yj([m,I/2]),P=[[u],[w===null?1:0],[x]],M=w;w=t.runWebGLProgram(R,$,"int32",P),_s(t,M);const z=x/2,H=z*2;for(let U=z;U>=1;U/=2)C(H,U,w.shape)}let v=w;w=tr({inputs:{x:w},backend:t,attrs:{begin:0,size:[m,r]}}),_s(t,v);let N=Yy({inputs:{x:g,indices:w},backend:t,attrs:{axis:1,batchDims:1}});_s(t,g);const T=c.slice(0,-1);T.push(r),v=w,w=ne({inputs:{x:w},attrs:{shape:T},backend:t}),_s(t,v);const S=N;return N=ne({inputs:{x:N},attrs:{shape:T},backend:t}),_s(t,S),[N,w]}const Cj={kernelName:kh,backendName:"webgl",kernelFunc:wj};class $j{constructor(e,t,s,o,r,i){this.variableNames=["Image","Transforms"],this.outputShape=i;const a=s==="nearest"?1:2;let l;switch(o){case"constant":l=1;break;case"reflect":l=2;break;case"wrap":l=3;break;case"nearest":l=4;break;default:l=1;break}this.userCode=`
            float mapCoord(float outCoord, float len) {
              float inCoord = outCoord;
              if(${l} == 2) {
                if (inCoord < 0.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz2 = 2.0 * len;
                    if (inCoord < sz2) {
                      inCoord = sz2 * float(int(float(-inCoord / sz2))) +
                      inCoord;
                    }
                    inCoord = inCoord < -len ? inCoord + sz2 : -inCoord - 1.0;
                  }
                } else if (inCoord > len - 1.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz2 = 2.0 * len;
                    inCoord -= sz2 * float(int(float(inCoord / sz2)));
                    if (inCoord >= len) {
                      inCoord = sz2 - inCoord - 1.0;
                    }
                  }
                }
                return clamp(inCoord, 0.0, len - 1.0);
              } else if (${l} == 3) {
                if (inCoord < 0.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz = len - 1.0;
                    inCoord += len * (float(int(float(-inCoord / sz))) + 1.0);
                  }
                } else if (inCoord > len - 1.0) {
                  if (len <= 1.0) {
                    inCoord = 0.0;
                  } else {
                    float sz = len - 1.0;
                    inCoord -= len * float(int(float(inCoord / sz)));
                  }
                }
                return clamp(inCoord, 0.0, len - 1.0);
              } else if (${l} == 4) {
                return clamp(outCoord, 0.0, len - 1.0);
              } else {
                return outCoord;
              }
            }

            float readWithFillValue(int batch, int coordY, int coordX,
              int channel) {
              float outputValue;
              if (0 <= coordY && coordY < ${e} && 0 <= coordX && coordX < ${t}) {
                  outputValue = getImage(batch, coordY, coordX, channel);
              } else {
                outputValue = float(${r});
              }
              return outputValue;
            }

            void main() {
              ivec4 coords = getOutputCoords();
              float outputValue;
              int batch = coords[0];
              int x = coords[2];
              int y = coords[1];
              int channel = coords[3];
              float xf = float(x);
              float yf = float(y);
              float a1 = getTransforms(batch, 0);
              float a2 = getTransforms(batch, 1);
              float a3 = getTransforms(batch, 2);
              float b1 = getTransforms(batch, 3);
              float b2 = getTransforms(batch, 4);
              float b3 = getTransforms(batch, 5);
              float c1 = getTransforms(batch, 6);
              float c2 = getTransforms(batch, 7);
              float projection = c1 * xf + c2 * yf + 1.0;
              if (projection == 0.0) {
                outputValue = float(${r});
              } else {
                float inX = (a1 * xf + a2 * yf + a3) / projection;
                float inY = (b1 * xf + b2 * yf + b3) / projection;
                float mapX = mapCoord(inX, float(${t}));
                float mapY = mapCoord(inY, float(${e}));

                if (${a} == 1) {
                  int coordY = int(round(mapY));
                  int coordX = int(round(mapX));
                  outputValue = readWithFillValue(batch, coordY, coordX,
                    channel);
                } else {
                  float yFloor = floor(mapY);
                  float xFloor = floor(mapX);
                  float yCeil = yFloor + 1.0;
                  float xCeil = xFloor + 1.0;
                  float valueYFloor = (xCeil - mapX) *
                  readWithFillValue(batch, int(yFloor), int(xFloor), channel) +
                  (mapX - xFloor) *
                  readWithFillValue(batch, int(yFloor), int(xCeil), channel);
                  float valueYCeil = (xCeil - mapX) *
                  readWithFillValue(batch, int(yCeil), int(xFloor), channel) +
                  (mapX - xFloor) *
                  readWithFillValue(batch, int(yCeil), int(xCeil), channel);
                  outputValue = (yCeil - mapY) * valueYFloor +
                  (mapY - yFloor) * valueYCeil;
                }
              }
              setOutput(outputValue);
            }
        `}}function vj(n){const{inputs:e,backend:t,attrs:s}=n,{image:o,transforms:r}=e,{interpolation:i,fillMode:a,fillValue:l,outputShape:c}=s,[u,h,d,p]=o.shape,[f,m]=c??[h,d],g=[u,f,m,p],x=new $j(h,d,i,a,l,g);return t.runWebGLProgram(x,[o,r],"float32")}const Ij={kernelName:Sh,backendName:"webgl",kernelFunc:vj};function kj(n){const{inputs:e,attrs:t,backend:s}=n,{axis:o}=t,{x:r}=e;qi(r,"unique"),console.warn("WARNING: ","UI might be locked temporarily as data is being downloaded");const i=s.readSync(r.dataId),{outputValues:a,outputShape:l,indices:c}=IP(i,o,r.shape,r.dtype);return[s.makeTensorInfo(l,r.dtype,a),s.makeTensorInfo([c.length],"int32",c)]}const Sj={kernelName:Nh,backendName:"webgl",kernelFunc:kj};function Nj(n){const{inputs:e,backend:t,attrs:s}=n,{value:o}=e;let{axis:r}=s;r<0&&(r+=o.shape.length);const i=o,a=i.shape.length,l=o.shape[r],c=new Array(a-1);let u=0;for(let m=0;m<a;m++)m!==r&&(c[u++]=i.shape[m]);const h=[],d=new Array(a).fill(0),p=i.shape.slice();p[r]=1;const f=new Array(l);for(let m=0;m<f.length;m++){d[r]=m;const g=tr({inputs:{x:i},backend:t,attrs:{begin:d,size:p}}),x=ne({inputs:{x:g},backend:t,attrs:{shape:c}});f[m]=x,h.push(g)}return h.forEach(m=>t.disposeIntermediateTensorInfo(m)),f}const Tj={kernelName:Xl,backendName:"webgl",kernelFunc:Nj};class Ej{constructor(e,t){this.variableNames=["x","segmentIds"];const s=e.windowSize,o=e.batchSize,r=e.inSize,i=e.numSegments,a=i*Math.ceil(r/s);this.outputShape=[o,a];const l="0.0",c="sumValue",u=Math.floor(s/4)*4,h=s%4,d=`
        sumValue += dot(values, segFilter);
    `;let p="";r%s>0&&(p=`
        if (inIdx < 0 || inIdx >= ${r}) {
          return initializationValue;
        }
      `);let f="";r%s>0&&(f=`
        if (inIdx < 0 || inIdx >= ${r}) {
          return -1.0;
        }
      `),this.userCode=`
      const float initializationValue = ${l};

      float getValue(int batch, int inIdx) {
        ${p}
        return getX(batch, inIdx);
      }

      float getSegmentIdAtIndex(int inIdx) {
        ${f}
        return getSegmentIds(inIdx);
      }

      void main() {
        ivec2 coords = getOutputCoords();
        int batch = coords[0];
        int outIdx = coords[1];
        int inOffset = int(floor(float(outIdx) / float(
          ${i})) * float(${s}));
        int currentSeg = int(mod(float(outIdx), float(${i})));

        float sumValue = 0.0;

        for (int i = 0; i < ${u}; i += 4) {
          int inIdx = inOffset + i;
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            getValue(batch, inIdx + 3)
          );

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 1)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 2)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 3)) == currentSeg ? 1 : 0
          );

          ${d}
        }

        int inIdx = inOffset + ${u};
        if (${h===1}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            initializationValue,
            initializationValue,
            initializationValue
          );

          int inIdxSeg = int(getSegmentIdAtIndex(inIdx));

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            0,
            0,
            0
          );

          ${d}
        } else if (${h===2}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            initializationValue,
            initializationValue
          );

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 1)) == currentSeg ? 1 : 0,
              0,
              0
          );

          ${d}
        } else if (${h===3}) {
          vec4 values = vec4(
            getValue(batch, inIdx),
            getValue(batch, inIdx + 1),
            getValue(batch, inIdx + 2),
            initializationValue
          );

          vec4 segFilter = vec4(
            int(getSegmentIdAtIndex(inIdx)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 1)) == currentSeg ? 1 : 0,
            int(getSegmentIdAtIndex(inIdx + 2)) == currentSeg ? 1 : 0,
            0
          );

          ${d}
        }
        setOutput(${c});
      }
    `}}function Rj(n){const{inputs:e,backend:t,attrs:s}=n,{x:o,segmentIds:r}=e,{numSegments:i}=s,a=o.shape.length,l=[];let c=0;const u=Ke([c],a);let h=o;u!=null&&(h=At({inputs:{x:o},backend:t,attrs:{perm:u}}),l.push(h),c=Qe(1,a)[0]);const d=p2(h.shape,c,i),p=q([h.shape[c]]),f=ne({inputs:{x:h},backend:t,attrs:{shape:[-1,p]}});l.push(f);const m=Eh(o.dtype),g=(y,C,v,N,T)=>{const S=y.shape[0],I=y.shape[1],$=d2(I,T),R={windowSize:$,inSize:I,batchSize:S,numSegments:T},O=new Ej(R,C),P=t.compileAndRun(O,[y,v],N);if(l.push(P),P.shape[1]===T)return P;const M=sw({backend:t,attrs:{start:0,stop:T,step:1,dtype:"float32"}}),z=ow({inputs:{x:M},backend:t,attrs:{reps:[I/$]}});return l.push(M),l.push(z),g(P,C,z,N,T)},x=g(f,"unsortedSegmentSum",r,m,i),b=ne({inputs:{x},backend:t,attrs:{shape:d}});let w=b;if(u!=null){l.push(b);const y=Ss(u);w=At({inputs:{x:w},backend:t,attrs:{perm:y}})}return l.forEach(y=>t.disposeIntermediateTensorInfo(y)),w}const Dj={kernelName:Yl,backendName:"webgl",kernelFunc:Rj};const Aj=[mB,xB,wB,vB,kB,TB,RB,AB,LB,PB,VB,GB,qB,ZB,ez,nz,oz,lz,uz,dz,gz,vz,kz,Ez,Dz,Mz,Bz,Uz,JP,jz,Zz,t4,a4,u4,d4,f4,g4,w4,v4,S4,T4,R4,A4,_4,M4,V4,U4,j4,X4,Z4,tV,rV,cV,dV,mV,gV,bV,wV,$V,IV,SV,RV,FV,LV,PV,VV,GV,KV,JV,ZP,eW,Xz,sW,iW,cW,eB,pW,xW,yW,vW,SW,RW,FW,MW,VW,GW,jW,YW,JW,eU,oU,iU,lU,uU,dU,gU,wU,IU,AU,sB,LU,BU,WU,HU,Fz,KU,YU,JU,tG,rG,nB,aG,cG,hG,pG,fG,Oz,TU,xG,CG,kG,rB,EG,AG,LG,BG,UG,HG,KG,ZG,eH,sH,iH,cH,pH,gH,wH,vH,Cz,RU,SH,TH,RH,AH,OH,LH,PH,zH,WH,HH,qH,XH,ZH,ej,nj,oj,ij,EU,dB,cj,dj,fj,xj,Cj,Ij,pB,Sj,Tj,Dj,XU];for(const n of Aj)ng(n);class Ca{autoencoder=null;seqLen;mean=0;std=1;trained=!1;constructor(e=20){this.seqLen=e}buildAutoencoder(){const e=this.seqLen,t=32,s=16,o=Tb({shape:[e,1],name:"measurement_sequence"}),r=ya({filters:t,kernelSize:3,padding:"same",activation:"relu",name:"cnn_short"}).apply(o),i=ya({filters:t,kernelSize:7,padding:"same",activation:"relu",name:"cnn_long"}).apply(o),a=dR({name:"dual_path_concat"}).apply([r,i]),l=ya({filters:t,kernelSize:1,activation:"relu",name:"cross_scale_proj"}).apply(a),c=pR({layer:s1({units:s,returnSequences:!0,name:"lstm_core"}),name:"bilstm"}).apply(l),u=To({units:1,activation:"tanh",name:"attention_score"}).apply(c),h=e1({axis:1,name:"attention_weights"}).apply(u),d=t1({name:"attention_applied"}).apply([c,h]),p=n1({name:"context_vector"}).apply(d),f=To({units:s,activation:"relu",name:"bottleneck"}).apply(p),m=To({units:e,activation:"linear",name:"reconstruction"}).apply(f),g=Nb({inputs:o,outputs:[m,h],name:"dca_bilstm_autoencoder"});return g.compile({optimizer:as.adam(.005),loss:["meanSquaredError",null],lossWeights:[1,0]}),g}normalise(e){this.mean=e.reduce((s,o)=>s+o,0)/e.length;const t=e.reduce((s,o)=>s+(o-this.mean)**2,0)/e.length;return this.std=Math.sqrt(t)||1,e.map(s=>(s-this.mean)/this.std)}denormalise(e){return e.map(t=>t*this.std+this.mean)}async train(e,t=40,s){if(e.length<this.seqLen){console.warn("DCA-BiLSTM: not enough data, need at least",this.seqLen,"readings");return}const o=this.normalise(e),r=this.seqLen,i=[];for(let u=0;u<=o.length-r;u++)i.push(o.slice(u,u+r));const a=Fa(i.map(u=>u.map(h=>[h])),[i.length,r,1]),l=fr(i,[i.length,r]),c=st([i.length,r,1]);this.autoencoder||(this.autoencoder=this.buildAutoencoder()),await this.autoencoder.fit(a,[l,c],{epochs:t,batchSize:Math.min(8,i.length),shuffle:!0,verbose:0,callbacks:{onEpochEnd:(u,h)=>{s?.({epoch:u+1,totalEpochs:t,loss:h?.loss??0})}}}),a.dispose(),l.dispose(),c.dispose(),this.trained=!0}async analyse(e){if(!this.autoencoder||!this.trained)return null;const t=this.seqLen,s=e.slice(-t);if(s.length<t)return null;const o=s.map($=>($-this.mean)/this.std),r=Fa([o.map($=>[$])],[1,t,1]),[i,a]=this.autoencoder.predict(r),l=Array.from(await i.data()),c=Array.from(await a.data());r.dispose(),i.dispose(),a.dispose();const u=this.denormalise(l),h=s.map(($,R)=>Math.abs($-(u[R]??$))),d=Math.max(...h)||1,p=h.map($=>$/d),f=c.slice(0,t),m=Math.max(...f)||1,g=f.map($=>$/m),x=s.slice(-5),b=x.length,w=(b-1)/2,y=x.reduce(($,R)=>$+R,0)/b,C=x.reduce(($,R,O)=>$+(O-w)*(R-y),0)/x.reduce(($,R,O)=>$+(O-w)**2,0)||0,v=C/(y||1),N=v>.02?"rising":v<-.02?"falling":"stable",T=Math.min(Math.abs(v)*10,1),S=(u[t-1]??s[s.length-1])+C,I=Math.min(.7*(h.reduce(($,R)=>$+R,0)/h.length/d)+.3*Math.max(...p),1);return{scores:p,attentionWeights:g,trendDirection:N,trendConfidence:T,overallAnomalyScore:I,predictedNext:S,reconstructed:u}}dispose(){this.autoencoder?.dispose(),this.autoencoder=null,this.trained=!1}getMean(){return this.mean}getStd(){return this.std}static get minReadings(){return 10}static layerSummary(){return[{name:"Input",shape:"[T, 1]",desc:"Normalised measurement sequence",color:"text-muted-foreground"},{name:"Conv1D (k=3)",shape:"[T, 32]",desc:"Short-scale: local spikes & step changes",color:"text-blue-400",path:"short"},{name:"Conv1D (k=7)",shape:"[T, 32]",desc:"Long-scale: gradients & contamination drift",color:"text-violet-400",path:"long"},{name:"Concat + Proj",shape:"[T, 32]",desc:"Dual-path merge via 1×1 convolution",color:"text-primary"},{name:"BiLSTM",shape:"[T, 32]",desc:"Bidirectional temporal context (fwd + bwd)",color:"text-yellow-400"},{name:"Attention",shape:"[T, 1]→[32]",desc:"Soft-weights: which readings drove anomaly",color:"text-orange-400"},{name:"Bottleneck",shape:"[16]",desc:"Compressed latent representation",color:"text-green-400"},{name:"Reconstruction",shape:"[T]",desc:"Re-synthesised sequence — error = anomaly",color:"text-red-400"}]}}class gr{detectors=[];nEstimators;seqLen;trained=!1;constructor(e,t=5){this.seqLen=e,this.nEstimators=t}static get minReadings(){return 12}async train(e,t=30,s){if(e.length<gr.minReadings)return;this.dispose();const o=e.length,r=[42,137,271,314,999,1618,2718,31415].slice(0,this.nEstimators);for(let i=0;i<this.nEstimators;i++){let l=r[i]>>>0;const c=()=>(l=Math.imul(l^l>>>16,73244475),l=Math.imul(l^l>>>16,73244475),l^=l>>>16,(l>>>0)/4294967295),u=Array.from({length:o},()=>e[Math.floor(c()*o)]),h=new Ca(this.seqLen);await h.train(u,t,d=>s?.({...d,totalEpochs:t*this.nEstimators,epoch:i*t+d.epoch,estimator:i+1})),this.detectors.push(h)}this.trained=!0}async analyse(e){if(!this.trained||!this.detectors.length)return null;const s=(await Promise.all(this.detectors.map(w=>w.analyse(e)))).filter(w=>w!==null);if(!s.length)return null;const o=s[0].scores.length,r=w=>{const y=s.map(N=>N[w]),C=Array.from({length:o},(N,T)=>y.reduce((S,I)=>S+(I[T]??0),0)/y.length),v=Array.from({length:o},(N,T)=>{const S=y.map($=>$[T]??0),I=C[T];return Math.sqrt(S.reduce(($,R)=>$+(R-I)**2,0)/S.length)});return{mean:C,std:v}},{mean:i,std:a}=r("scores"),{mean:l}=r("attentionWeights"),{mean:c}=r("reconstructed"),u=i.map((w,y)=>Math.max(0,w-1.5*(a[y]??0))),h=i.map((w,y)=>Math.min(1,w+1.5*(a[y]??0))),d=a.reduce((w,y)=>w+y,0)/a.length,p=Math.max(0,1-d*4),f={};for(const w of s)f[w.trendDirection]=(f[w.trendDirection]??0)+1;const m=Object.entries(f).sort((w,y)=>y[1]-w[1])[0][0],g=s.reduce((w,y)=>w+y.trendConfidence,0)/s.length,x=s.reduce((w,y)=>w+y.overallAnomalyScore,0)/s.length,b=s.reduce((w,y)=>w+y.predictedNext,0)/s.length;return{scores:i,scoreStd:a,attentionWeights:l,reconstructed:c,lowerBound:u,upperBound:h,confidence:p,trendDirection:m,trendConfidence:g,overallAnomalyScore:x,predictedNext:b}}dispose(){for(const e of this.detectors)e.dispose();this.detectors=[],this.trained=!1}}const jc=5;class Ls{model=null;seqLen;mean=0;std=1;trained=!1;constructor(e){this.seqLen=Math.max(e,jc)}static get minReadings(){return jc}build(){const e=this.seqLen,t=Tb({shape:[e,1],name:"clam_input"}),s=ya({filters:32,kernelSize:5,padding:"same",activation:"relu",name:"clam_cnn"}).apply(t),o=s1({units:32,returnSequences:!0,name:"clam_lstm"}).apply(s),r=To({units:1,activation:"tanh",name:"clam_att_score"}).apply(o),i=e1({axis:1,name:"clam_att_weights"}).apply(r),a=t1({name:"clam_att_apply"}).apply([o,i]),l=n1({name:"clam_context"}).apply(a),c=To({units:16,activation:"relu",name:"clam_bottleneck"}).apply(l),u=To({units:e,activation:"linear",name:"clam_recon"}).apply(c),h=Nb({inputs:t,outputs:[u,i],name:"clam_autoencoder"});return h.compile({optimizer:as.adam(.008),loss:["meanSquaredError",null],lossWeights:[1,0]}),h}normalise(e){this.mean=e.reduce((s,o)=>s+o,0)/e.length;const t=e.reduce((s,o)=>s+(o-this.mean)**2,0)/e.length;return this.std=Math.sqrt(t)||1,e.map(s=>(s-this.mean)/this.std)}denormalise(e){return e.map(t=>t*this.std+this.mean)}async train(e,t=30,s){if(e.length<jc)return;const o=this.normalise(e),r=this.seqLen,i=[];for(let u=0;u<=o.length-r;u++)i.push(o.slice(u,u+r));if(!i.length){const u=[...o,...new Array(r-o.length).fill(0)];i.push(u.slice(0,r))}const a=Fa(i.map(u=>u.map(h=>[h])),[i.length,r,1]),l=fr(i,[i.length,r]),c=st([i.length,r,1]);this.model||(this.model=this.build()),await this.model.fit(a,[l,c],{epochs:t,batchSize:Math.min(4,i.length),shuffle:!0,verbose:0,callbacks:{onEpochEnd:(u,h)=>{s?.({epoch:u+1,totalEpochs:t,loss:h?.loss??0})}}}),a.dispose(),l.dispose(),c.dispose(),this.trained=!0}async analyse(e){if(!this.model||!this.trained)return null;const t=this.seqLen,s=e.slice(-t);if(s.length<t)return null;const o=s.map(I=>(I-this.mean)/this.std),r=Fa([o.map(I=>[I])],[1,t,1]),[i,a]=this.model.predict(r),l=Array.from(await i.data()),c=Array.from(await a.data()).slice(0,t);r.dispose(),i.dispose(),a.dispose();const u=this.denormalise(l),h=s.map((I,$)=>Math.abs(I-(u[$]??I))),d=Math.max(...h)||1,p=h.map(I=>I/d),f=Math.max(...c)||1,m=c.map(I=>I/f),g=s.slice(-5),x=g.length,b=(x-1)/2,w=g.reduce((I,$)=>I+$,0)/x,y=g.reduce((I,$,R)=>I+(R-b)*($-w),0)/(g.reduce((I,$,R)=>I+(R-b)**2,0)||1),C=y/(w||1),v=C>.02?"rising":C<-.02?"falling":"stable",N=Math.min(Math.abs(C)*10,1),T=(u[t-1]??s[s.length-1])+y,S=Math.min(.7*(h.reduce((I,$)=>I+$,0)/h.length/d)+.3*Math.max(...p),1);return{scores:p,attentionWeights:m,trendDirection:v,trendConfidence:N,overallAnomalyScore:S,predictedNext:T,reconstructed:u}}dispose(){this.model?.dispose(),this.model=null,this.trained=!1}}function rw(n,e=5){if(n.length<2)return{current:n[0]??0,previous:0,roc:0,absRoc:0,direction:"stable",windowReadings:0};const t=Math.min(e,Math.floor(n.length/2)),s=n.slice(-t),o=n.slice(-t*2,-t),r=s.reduce((u,h)=>u+h,0)/s.length,i=o.length?o.reduce((u,h)=>u+h,0)/o.length:r,a=i===0?0:(r-i)/i*100,l=Math.abs(a),c=l<2?"stable":a>0?"rising":"falling";return{current:r,previous:i,roc:a,absRoc:l,direction:c,windowReadings:t}}function iw(n,e){if(n.length<2)return{ulcerIndex:0,normalised:0,peakValue:n[0]??0,avgDrawdown:0,stressLevel:"low",interpretation:"Insufficient data"};let t=n[0];const s=[];for(const h of n)h>t&&(t=h),s.push(h/(t||1)*100-100);const o=Math.max(...n),r=n.map(h=>(Math.max(0,h-e*.3)/e)**2),i=Math.sqrt(r.reduce((h,d)=>h+d,0)/r.length),a=Math.min(i,1),l=s.reduce((h,d)=>h+Math.abs(d),0)/s.length;let c="low",u="Readings are consistently below contamination stress threshold.";return a>.7?(c="severe",u="Persistent high-level contamination. Immediate remediation review required."):a>.45?(c="high",u="Readings have been persistently elevated. Remediation effectiveness is in question."):a>.2&&(c="moderate",u="Moderate cumulative stress — monitor closely for further elevation."),{ulcerIndex:i,normalised:a,peakValue:o,avgDrawdown:l,stressLevel:c,interpretation:u}}function Du(n){let e=n>>>0;return()=>(e=Math.imul(e^e>>>16,73244475),e=Math.imul(e^e>>>16,73244475),e^=e>>>16,(e>>>0)/4294967295)}function $a(n,e){const t=n.length;if(!t)return 0;const s=new Array(e).fill(0);for(const o of n)s[o]++;return 1-s.reduce((o,r)=>o+(r/t)**2,0)}function Fj(n,e,t,s,o){const r=e.length;let i=-1/0,a=t[0],l=0;const c=$a(e,s);for(const u of t){const h=n.map(f=>f[u]),d=[...new Set(h)].sort((f,m)=>f-m),p=d.length>8?Array.from({length:8},(f,m)=>d[Math.floor(m*d.length/8)]):d;for(let f=0;f<p.length-1;f++){const m=(p[f]+p[f+1])/2,g=[],x=[];for(let w=0;w<r;w++)n[w][u]<=m?g.push(e[w]):x.push(e[w]);if(!g.length||!x.length)continue;const b=c-g.length/r*$a(g,s)-x.length/r*$a(x,s);b>i&&(i=b,a=u,l=m)}}return{feature:a,threshold:l,gain:i}}function Au(n,e,t,s,o,r,i,a){const l=e.length;if(t>=s||l<o||$a(e,i)<.01){const y=new Array(i).fill(0);for(const v of e)y[v]++;return{value:y.map(v=>v/l)}}const c=n[0].length,u=Array.from({length:c},(y,C)=>C),h=[],d=[...u];for(let y=d.length-1;y>0;y--){const C=Math.floor(a()*(y+1));[d[y],d[C]]=[d[C],d[y]]}h.push(...d.slice(0,Math.max(1,r)));const{feature:p,threshold:f,gain:m}=Fj(n,e,h,i);if(m<=0){const y=new Array(i).fill(0);for(const C of e)y[C]++;return{value:y.map(C=>C/l)}}const g=[],x=[],b=[],w=[];for(let y=0;y<l;y++)n[y][p]<=f?(g.push(n[y]),x.push(e[y])):(b.push(n[y]),w.push(e[y]));return{feature:p,threshold:f,left:Au(g,x,t+1,s,o,r,i,a),right:Au(b,w,t+1,s,o,r,i,a)}}function Fu(n,e){return n.value?n.value:e[n.feature]<=n.threshold?Fu(n.left,e):Fu(n.right,e)}function Oj(n=400){const e=Du(3737141761),t=[],s=[];function o(a,l){return a+e()*(l-a)}function r(a,l=0,c=1){return Math.max(l,Math.min(c,a))}for(let a=0;a<n;a++)t.push([r(o(0,.5)),r(o(0,.7)),r(o(0,.08)),r(o(0,.25)),0,r(o(.05,.4)),r(o(0,.05)),o(.33,1),r(o(.3,1))]),s.push(0);for(let a=0;a<n;a++)t.push([r(o(.4,.8)),r(o(.6,1.1)),r(o(.05,.2)),r(o(.2,.6)),r(o(0,.15)),r(o(.3,.8)),r(o(.03,.15)),o(.33,1),r(o(.2,.9))]),s.push(1);for(let a=0;a<n;a++)t.push([r(o(.7,2)),r(o(.9,3)),r(o(.1,.5)),r(o(.4,1)),r(o(.1,.8)),r(o(.4,1.5)),r(o(.05,.5)),o(.33,1),r(o(.1,1))]),s.push(2);const i=Array.from({length:t.length},(a,l)=>l);for(let a=i.length-1;a>0;a--){const l=Math.floor(e()*(a+1));[i[a],i[l]]=[i[l],i[a]]}return{X:i.map(a=>t[a]),y:i.map(a=>s[a])}}const _j=["Avg/DCGL Ratio","Max/DCGL Ratio","Rate of Change","Ulcer Index","Exceedance %","Variability (CV)","Trend Slope","Survey Class","Data Confidence"];class Lj{trees=[];trained=!1;nTrees;constructor(e=50){this.nTrees=e}train(){if(this.trained)return;const{X:e,y:t}=Oj(400),s=Du(4031666065),o=e.length,r=Math.ceil(Math.sqrt(e[0].length));for(let i=0;i<this.nTrees;i++){const a=[],l=[];for(let u=0;u<o;u++){const h=Math.floor(s()*o);a.push(e[h]),l.push(t[h])}const c=Au(a,l,0,6,4,r,3,Du(i*997));this.trees.push(c)}this.trained=!0}predict(e){this.trained||this.train();const t=[e.avgRatio,e.maxRatio,e.roc,e.ulcerNorm,e.exceedancePct,e.stdCv,e.trendSlope,e.classRank,e.readingCount],s=[0,0,0];for(const l of this.trees){const c=Fu(l,t);for(let u=0;u<3;u++)s[u]+=(c[u]??0)/this.nTrees}const o=s[1]*.5+s[2]*1,r=o>.55?"High":o>.25?"Moderate":"Low",i=[.2,.3,.02,.1,0,.2,.02,.5,.8],a=_j.map((l,c)=>({name:l,value:t[c],weight:Math.abs(t[c]-i[c])})).sort((l,c)=>c.weight-l.weight).slice(0,4);return{riskScore:Math.min(o,1),riskLabel:r,probability:[s[0],s[1],s[2]],topFactors:a}}}function Mj(n,e,t){if(!n.length)return{avgRatio:0,maxRatio:0,roc:0,ulcerNorm:0,exceedancePct:0,stdCv:0,trendSlope:0,classRank:.5,readingCount:0};const s=n.filter(x=>isFinite(x)&&x>=0),o=s.length,r=s.reduce((x,b)=>x+b,0)/o,i=Math.max(...s),a=r||1,l=s.reduce((x,b)=>x+(b-a)**2,0)/o,c=Math.sqrt(l),u=rw(s),h=iw(s,e),d=(o-1)/2,p=r,f=s.reduce((x,b,w)=>x+(w-d)*(b-p),0)/(s.reduce((x,b,w)=>x+(w-d)**2,1)||1),m=Math.min(Math.abs(f/(e||1)),1),g={class_1:1,class_2:.67,class_3:.33};return{avgRatio:Math.min(r/(e||1),2),maxRatio:Math.min(i/(e||1),3),roc:Math.min(u.absRoc/100,1),ulcerNorm:h.normalised,exceedancePct:s.filter(x=>x>e).length/o,stdCv:Math.min(c/a,2),trendSlope:m,classRank:g[t]??.5,readingCount:Math.min(o/20,1)}}const Pj=ww(),bm=new Lj(50);function Vs(n,e=1){return isFinite(n)?n.toFixed(e):"—"}function Bj({label:n}){const e=n==="High"?"bg-orange-400/10 text-orange-400 border-orange-400/30":n==="Moderate"?"bg-yellow-400/10 text-yellow-400 border-yellow-400/30":"bg-primary/10 text-primary border-primary/30";return B.jsx("span",{className:`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${e}`,children:n})}function ym({value:n,color:e}){return B.jsx("div",{className:"h-1.5 w-full rounded-full bg-border overflow-hidden",children:B.jsx("div",{className:`h-full rounded-full ${e}`,style:{width:`${Math.min(n*100,100)}%`}})})}function zj({units:n}){const e=Rn.useMemo(()=>n.map(t=>{const s=t.readings.map(o=>o.value).filter(o=>isFinite(o)&&o>=0);return{unit:t,roc:rw(s),ui:iw(s,t.dcglW)}}),[n]);return e.length?B.jsxs("div",{className:"space-y-6",children:[B.jsxs("div",{className:"flex items-center gap-6 text-[10px] font-mono text-muted-foreground",children:[B.jsxs("div",{className:"flex items-center gap-1.5",children:[B.jsx("span",{className:"w-2.5 h-2.5 rounded-full bg-primary/60 inline-block"})," Rate of Change"]}),B.jsxs("div",{className:"flex items-center gap-1.5",children:[B.jsx("span",{className:"w-2.5 h-2.5 rounded-full bg-yellow-400/60 inline-block"})," Ulcer Index"]})]}),e.map(({unit:t,roc:s,ui:o})=>{const r=s.direction==="rising"?"text-orange-400":s.direction==="falling"?"text-primary":"text-muted-foreground",i=s.direction==="rising"?Im:s.direction==="falling"?km:Sm,a=o.stressLevel==="severe"?"bg-orange-400":o.stressLevel==="high"?"bg-yellow-400":o.stressLevel==="moderate"?"bg-primary/70":"bg-primary/30";return B.jsxs("div",{className:"rounded-xl border border-border bg-card/50 p-4 space-y-3",children:[B.jsxs("div",{className:"flex items-center justify-between gap-3",children:[B.jsxs("div",{children:[B.jsx("p",{className:"text-sm font-semibold text-foreground",children:t.name}),B.jsxs("p",{className:"text-[10px] text-muted-foreground",children:[t.readingCount," readings · ",t.classification.replace("_"," ")]})]}),B.jsxs("div",{className:`flex items-center gap-1 text-xs font-mono font-bold ${r}`,children:[B.jsx(i,{className:"w-4 h-4"}),s.direction==="stable"?"Stable":`${s.roc>0?"+":""}${Vs(s.roc,1)}%`]})]}),B.jsxs("div",{className:"grid grid-cols-2 gap-4",children:[B.jsxs("div",{className:"space-y-1.5",children:[B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground uppercase tracking-wide",children:"Rate of Change"}),B.jsxs("div",{className:"flex items-baseline gap-1.5",children:[B.jsx("span",{className:`text-lg font-mono font-black ${r}`,children:s.direction==="stable"?"±0":`${s.roc>0?"+":""}${Vs(s.roc,1)}%`}),B.jsxs("span",{className:"text-[10px] text-muted-foreground",children:["per ",s.windowReadings,"-reading window"]})]}),B.jsxs("div",{className:"text-[10px] text-muted-foreground/70",children:[Vs(s.previous)," → ",Vs(s.current)," dpm/100cm²"]}),B.jsx(ym,{value:Math.min(s.absRoc/50,1),color:s.direction==="rising"?"bg-orange-400":"bg-primary"})]}),B.jsxs("div",{className:"space-y-1.5",children:[B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground uppercase tracking-wide",children:"Ulcer Index"}),B.jsxs("div",{className:"flex items-baseline gap-1.5",children:[B.jsx("span",{className:`text-lg font-mono font-black ${o.stressLevel==="severe"||o.stressLevel==="high"?"text-orange-400":o.stressLevel==="moderate"?"text-yellow-400":"text-primary"}`,children:Vs(o.normalised*100,0)}),B.jsx("span",{className:"text-[10px] text-muted-foreground",children:"/ 100"})]}),B.jsxs("div",{className:`text-[10px] capitalize font-mono ${o.stressLevel==="severe"||o.stressLevel==="high"?"text-orange-400":"text-muted-foreground/70"}`,children:[o.stressLevel," stress"]}),B.jsx(ym,{value:o.normalised,color:a})]})]}),B.jsx("p",{className:"text-[10px] text-muted-foreground/60 leading-tight border-t border-border/40 pt-2",children:o.interpretation}),t.readings.length>=3&&B.jsx(qc,{width:"100%",height:48,children:B.jsxs(fw,{data:t.readings.slice(-20).map((l,c)=>({i:c,v:l.value})),margin:{top:0,right:0,bottom:0,left:0},children:[B.jsx("defs",{children:B.jsxs("linearGradient",{id:`sg-${t.id}`,x1:"0",y1:"0",x2:"0",y2:"1",children:[B.jsx("stop",{offset:"0%",stopColor:"#00ffc8",stopOpacity:.2}),B.jsx("stop",{offset:"100%",stopColor:"#00ffc8",stopOpacity:0})]})}),B.jsx(Nm,{y:t.dcglW,stroke:"#FF6B00",strokeDasharray:"2 2",strokeOpacity:.5}),B.jsx(mw,{dataKey:"v",stroke:"#00ffc8",strokeWidth:1.5,fill:`url(#sg-${t.id})`,dot:!1})]})})]},t.id)})]}):B.jsxs("div",{className:"py-8 text-center",children:[B.jsx(pw,{className:"w-8 h-8 text-muted-foreground/30 mx-auto mb-2"}),B.jsx("p",{className:"text-sm text-muted-foreground",children:"No readings yet — add measurements to survey units."})]})}function Vj({readings:n,result:e,dcglW:t,isBagging:s}){const o=s?e:null,r=e.scores.length,a=n.slice(-r).map((l,c)=>({t:new Date(l.timestamp).toLocaleDateString("en-US",{month:"short",day:"numeric"}),value:l.value,reconstructed:e.reconstructed[c]??l.value,score:e.scores[c]??0,lower:o?.lowerBound[c]??e.scores[c]??0,upper:o?.upperBound[c]??e.scores[c]??0,attention:e.attentionWeights[c]??0}));return B.jsxs("div",{className:"space-y-3",children:[B.jsxs("div",{children:[B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1",children:"Measurement vs Reconstruction"}),B.jsx(qc,{width:"100%",height:120,children:B.jsxs(xw,{data:a,margin:{top:4,right:4,bottom:0,left:0},children:[B.jsx(Cp,{dataKey:"t",tick:{fontSize:9,fill:"#666"},tickLine:!1,axisLine:!1}),B.jsx($p,{tick:{fontSize:9,fill:"#666"},tickLine:!1,axisLine:!1,width:38}),B.jsx(vp,{contentStyle:{background:"#0d1117",border:"1px solid #333",borderRadius:8,fontSize:10},formatter:(l,c)=>[l.toFixed(1),c==="value"?"Measured":"Model"]}),B.jsx(Nm,{y:t,stroke:"#FF6B00",strokeDasharray:"3 2",label:{value:"DCGL_W",fill:"#FF6B00",fontSize:9}}),B.jsx(Ip,{dataKey:"value",stroke:"#00ffc8",strokeWidth:2,dot:!1,name:"value"}),B.jsx(Ip,{dataKey:"reconstructed",stroke:"#d4a843",strokeWidth:1.5,dot:!1,strokeDasharray:"4 2",name:"reconstructed"})]})})]}),B.jsxs("div",{children:[B.jsxs("p",{className:"text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1",children:["Anomaly Score",s?" ± Confidence Interval":""]}),B.jsx(qc,{width:"100%",height:70,children:B.jsxs(bw,{data:a,margin:{top:0,right:4,bottom:0,left:0},children:[B.jsx(Cp,{dataKey:"t",tick:{fontSize:9,fill:"#666"},tickLine:!1,axisLine:!1}),B.jsx($p,{domain:[0,1],tick:{fontSize:9,fill:"#666"},tickLine:!1,axisLine:!1,width:28}),B.jsx(vp,{contentStyle:{background:"#0d1117",border:"1px solid #333",borderRadius:8,fontSize:10},formatter:l=>[`${(l*100).toFixed(0)}%`,"Anomaly"]}),B.jsx(kp,{dataKey:"score",radius:[2,2,0,0],children:a.map((l,c)=>B.jsx(yw,{fill:l.score>.7?"#FF6B00":l.score>.4?"#d4a843":"#00ffc8"},c))}),s&&B.jsx(kp,{dataKey:"upper",fill:"rgba(255,107,0,0.1)",radius:[2,2,0,0]})]})}),s&&o&&B.jsxs("p",{className:"text-[10px] text-muted-foreground/60 mt-1",children:["Ensemble confidence: ",(o.confidence*100).toFixed(0),"% · 5 bootstrap models"]})]}),B.jsxs("div",{children:[B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1",children:"Attention weights"}),B.jsx("div",{className:"flex gap-0.5 h-5",children:a.map((l,c)=>B.jsx("div",{className:"flex-1 rounded-sm",title:`${l.t}: ${(l.attention*100).toFixed(0)}% attention`,style:{background:`rgba(212,168,67,${.1+l.attention*.9})`}},c))})]})]})}function Wj({units:n}){const[e,t]=Rn.useState(new Map),s=Rn.useRef(new Map);Rn.useEffect(()=>()=>{s.current.forEach(l=>l.dispose())},[]);const o=Rn.useCallback((l,c)=>{t(u=>{const h=new Map(u);return h.set(l,{phase:"idle",progress:null,result:null,mode:"dca",...u.get(l),...c}),h})},[]),r=Rn.useCallback(async(l,c)=>{const u=l.readings.map(h=>h.value).filter(h=>isFinite(h)&&h>=0);s.current.get(l.id)?.dispose(),o(l.id,{phase:"training",progress:null,result:null,mode:c});try{if(c==="dca"){const h=Math.min(20,u.length),d=new Ca(h);s.current.set(l.id,d),await d.train(u,40,f=>o(l.id,{progress:f}));const p=await d.analyse(u);o(l.id,{phase:p?"done":"insufficient",result:p})}else if(c==="bagging"){const h=Math.min(20,u.length),d=new gr(h,5);s.current.set(l.id,d),await d.train(u,25,f=>o(l.id,{progress:f}));const p=await d.analyse(u);o(l.id,{phase:p?"done":"insufficient",result:p})}else{const h=Math.min(20,u.length),d=new Ls(h);s.current.set(l.id,d),await d.train(u,30,f=>o(l.id,{progress:f}));const p=await d.analyse(u);o(l.id,{phase:p?"done":"insufficient",result:p})}}catch{o(l.id,{phase:"idle"})}},[o]),i=n.filter(l=>l.readingCount>=Ls.minReadings),a=n.filter(l=>l.readingCount<Ls.minReadings);return n.length?B.jsxs("div",{className:"space-y-4",children:[B.jsx("div",{className:"flex flex-wrap gap-2 text-[10px]",children:[{id:"dca",label:"DCA-BiLSTM",desc:"Dual CNN + BiLSTM",min:Ca.minReadings,color:"text-primary border-primary/30 bg-primary/5"},{id:"bagging",label:"Bagging ×5",desc:"5 bootstrap models",min:gr.minReadings,color:"text-violet-400 border-violet-400/30 bg-violet-400/5"},{id:"clam",label:"CLAM",desc:"Lighter, data-sparse",min:Ls.minReadings,color:"text-blue-400 border-blue-400/30 bg-blue-400/5"}].map(l=>B.jsxs("div",{className:`px-2 py-1 rounded border ${l.color} font-mono`,children:[l.label," — ",l.desc," · min ",l.min," readings"]},l.id))}),i.map(l=>{const c=e.get(l.id)??{phase:"idle",progress:null,result:null,mode:"dca"},u=l.readings.map(f=>f.value).filter(f=>isFinite(f)&&f>=0),h=c.mode==="bagging",d=f=>f>.7?"text-orange-400":f>.4?"text-yellow-400":"text-primary",p=c.result?.trendDirection==="rising"?Im:c.result?.trendDirection==="falling"?km:Sm;return B.jsxs("div",{className:"rounded-xl border border-border bg-card/60 p-4 space-y-3",children:[B.jsxs("div",{className:"flex items-start justify-between gap-3 flex-wrap",children:[B.jsxs("div",{children:[B.jsx("p",{className:"text-sm font-semibold text-foreground",children:l.name}),B.jsxs("p",{className:"text-xs text-muted-foreground",children:[l.readingCount," readings"]})]}),c.phase==="idle"&&B.jsx("div",{className:"flex items-center gap-1.5 flex-wrap",children:["dca","bagging","clam"].map(f=>{const m={dca:Ca.minReadings,bagging:gr.minReadings,clam:Ls.minReadings},g=u.length<m[f],x={dca:"border-primary/40 text-primary hover:bg-primary/10",bagging:"border-violet-400/40 text-violet-400 hover:bg-violet-400/10",clam:"border-blue-400/40 text-blue-400 hover:bg-blue-400/10"};return B.jsx("button",{onClick:()=>!g&&r(l,f),disabled:g,className:`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold transition-colors ${x[f]} disabled:opacity-30 disabled:cursor-not-allowed`,title:g?`Needs ${m[f]} readings (have ${u.length})`:"",children:f==="dca"?"DCA-BiLSTM":f==="bagging"?"Bagging ×5":"CLAM"},f)})}),c.phase==="training"&&B.jsxs("div",{className:"flex items-center gap-1.5 text-xs text-muted-foreground",children:[B.jsx(vm,{className:"w-3.5 h-3.5 animate-spin"}),c.progress?`${c.mode==="bagging"?`Estimator ${c.progress.estimator??"?"}/5 · `:""}Epoch ${c.progress.epoch}/${c.progress.totalEpochs} · loss ${c.progress.loss.toFixed(4)}`:"Initialising…"]})]}),c.phase==="training"&&c.progress&&B.jsx("div",{className:"h-1 rounded-full bg-border overflow-hidden",children:B.jsx("div",{className:"h-full bg-primary rounded-full transition-all duration-150",style:{width:`${c.progress.epoch/c.progress.totalEpochs*100}%`}})}),c.phase==="done"&&c.result&&B.jsxs("div",{className:"space-y-4",children:[B.jsxs("div",{className:"grid grid-cols-3 gap-3",children:[B.jsxs("div",{className:"text-center",children:[B.jsxs("p",{className:`text-xl font-mono font-black ${d(c.result.overallAnomalyScore)}`,children:[(c.result.overallAnomalyScore*100).toFixed(0),"%"]}),B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground uppercase",children:"Anomaly"}),h&&B.jsxs("p",{className:"text-[10px] text-violet-400",children:["conf. ",(c.result.confidence*100).toFixed(0),"%"]})]}),B.jsxs("div",{className:"text-center",children:[B.jsx(p,{className:`w-5 h-5 mx-auto ${c.result.trendDirection==="rising"?"text-orange-400":c.result.trendDirection==="falling"?"text-primary":"text-muted-foreground"}`}),B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground uppercase mt-1",children:"Trend"}),B.jsx("p",{className:"text-[10px] text-muted-foreground capitalize",children:c.result.trendDirection})]}),B.jsxs("div",{className:"text-center",children:[B.jsx("p",{className:`text-xl font-mono font-black ${c.result.predictedNext>l.dcglW?"text-orange-400":"text-foreground"}`,children:Vs(c.result.predictedNext,0)}),B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground uppercase",children:"Next"}),c.result.predictedNext>l.dcglW&&B.jsx("p",{className:"text-[10px] text-orange-400",children:"⚠ DCGL risk"})]})]}),B.jsx(Vj,{readings:l.readings,result:c.result,dcglW:l.dcglW,isBagging:h}),B.jsxs("div",{className:"flex items-center justify-between",children:[B.jsx("span",{className:"text-[10px] font-mono text-primary/60",children:c.mode==="dca"?"DCA-BiLSTM":c.mode==="bagging"?"Bagging Ensemble":"CLAM"}),B.jsxs("button",{onClick:()=>o(l.id,{phase:"idle",result:null}),className:"text-[10px] font-mono text-muted-foreground/40 hover:text-primary transition-colors flex items-center gap-1",children:[B.jsx(gw,{className:"w-2.5 h-2.5"})," Re-run"]})]})]})]},l.id)}),a.map(l=>B.jsxs("div",{className:"rounded-xl border border-border/30 bg-card/20 p-3 flex items-center gap-3",children:[B.jsx(wm,{className:"w-4 h-4 text-muted-foreground/30 shrink-0"}),B.jsxs("div",{className:"flex-1 min-w-0",children:[B.jsx("p",{className:"text-xs text-muted-foreground/50 truncate",children:l.name}),B.jsxs("p",{className:"text-[10px] text-muted-foreground/30",children:[l.readingCount," readings — CLAM needs ≥",Ls.minReadings]})]}),B.jsx("div",{className:"h-1 w-14 rounded-full bg-border overflow-hidden",children:B.jsx("div",{className:"h-full bg-muted-foreground/20",style:{width:`${Math.min(l.readingCount/Ls.minReadings*100,100)}%`}})})]},l.id))]}):B.jsxs("div",{className:"py-8 text-center",children:[B.jsx(Cm,{className:"w-8 h-8 text-muted-foreground/30 mx-auto mb-2"}),B.jsx("p",{className:"text-sm text-muted-foreground",children:"No survey units with readings yet."})]})}function Uj({units:n}){const[e,t]=Rn.useState(!1);Rn.useEffect(()=>{bm.train(),t(!0)},[]);const s=Rn.useMemo(()=>e?n.map(i=>{const a=i.readings.map(u=>u.value).filter(u=>isFinite(u)&&u>=0);if(!a.length)return{unit:i,features:null,risk:null};const l=Mj(a,i.dcglW,i.classification),c=bm.predict(l);return{unit:i,features:l,risk:c}}).sort((i,a)=>(a.risk?.riskScore??0)-(i.risk?.riskScore??0)):[],[e,n]);if(!n.length)return B.jsxs("div",{className:"py-8 text-center",children:[B.jsx($m,{className:"w-8 h-8 text-muted-foreground/30 mx-auto mb-2"}),B.jsx("p",{className:"text-sm text-muted-foreground",children:"No survey units to classify yet."})]});const o=s.filter(i=>i.risk?.riskLabel==="High").length,r=s.filter(i=>i.risk?.riskLabel==="Moderate").length;return B.jsxs("div",{className:"space-y-4",children:[B.jsx("div",{className:"grid grid-cols-3 gap-3",children:[{label:"High Risk",count:o,color:"text-orange-400 border-orange-400/20 bg-orange-400/5"},{label:"Moderate",count:r,color:"text-yellow-400 border-yellow-400/20 bg-yellow-400/5"},{label:"Low Risk",count:s.length-o-r,color:"text-primary border-primary/20 bg-primary/5"}].map(i=>B.jsxs("div",{className:`rounded-xl border p-3 text-center ${i.color}`,children:[B.jsx("p",{className:"text-2xl font-mono font-black",children:i.count}),B.jsx("p",{className:"text-[10px] font-mono uppercase",children:i.label})]},i.label))}),B.jsx("div",{className:"p-3 rounded-lg bg-card/40 border border-border/50",children:B.jsxs("p",{className:"text-[10px] text-muted-foreground leading-relaxed",children:[B.jsx("span",{className:"text-foreground font-semibold",children:"Knowledge-seeded Random Forest"})," — 50 trees trained on 1,200 synthetic survey unit profiles derived from MARSSIM/NRC rules. Classifies each unit's likelihood of failing the Final Status Survey based on 9 features extracted from the reading history."]})}),B.jsx("div",{className:"space-y-3",children:s.map(({unit:i,features:a,risk:l})=>!l||!a?B.jsx("div",{className:"rounded-xl border border-border/30 p-3 flex items-center gap-3",children:B.jsxs("p",{className:"text-xs text-muted-foreground/50",children:[i.name," — no readings"]})},i.id):B.jsxs("div",{className:"rounded-xl border border-border bg-card/60 p-4 space-y-3",children:[B.jsxs("div",{className:"flex items-center justify-between gap-3",children:[B.jsxs("div",{children:[B.jsx("p",{className:"text-sm font-semibold text-foreground",children:i.name}),B.jsxs("p",{className:"text-[10px] text-muted-foreground",children:[i.readingCount," readings · ",i.classification.replace("_"," ")]})]}),B.jsxs("div",{className:"flex items-center gap-2",children:[B.jsxs("span",{className:`text-xl font-mono font-black ${l.riskScore>.55?"text-orange-400":l.riskScore>.25?"text-yellow-400":"text-primary"}`,children:[(l.riskScore*100).toFixed(0),"%"]}),B.jsx(Bj,{label:l.riskLabel})]})]}),B.jsx("div",{className:"space-y-1.5",children:[{label:"Low Risk (FSS pass)",p:l.probability[0],color:"bg-primary"},{label:"Moderate (borderline)",p:l.probability[1],color:"bg-yellow-400"},{label:"High Risk (FSS fail)",p:l.probability[2],color:"bg-orange-400"}].map(c=>B.jsxs("div",{className:"space-y-0.5",children:[B.jsxs("div",{className:"flex justify-between text-[10px] text-muted-foreground/70",children:[B.jsx("span",{children:c.label}),B.jsxs("span",{className:"font-mono",children:[(c.p*100).toFixed(0),"%"]})]}),B.jsx("div",{className:"h-1 rounded-full bg-border overflow-hidden",children:B.jsx("div",{className:`h-full ${c.color} rounded-full`,style:{width:`${c.p*100}%`}})})]},c.label))}),B.jsxs("div",{className:"border-t border-border/30 pt-2 space-y-1",children:[B.jsx("p",{className:"text-[10px] font-mono text-muted-foreground/60 uppercase",children:"Top Risk Factors"}),l.topFactors.map((c,u)=>B.jsxs("div",{className:"flex items-center justify-between gap-2 text-[10px]",children:[B.jsx("span",{className:"text-muted-foreground/70",children:c.name}),B.jsxs("div",{className:"flex items-center gap-2",children:[B.jsx("span",{className:"font-mono text-foreground",children:Vs(c.value,3)}),B.jsx("div",{className:"w-12 h-1 rounded-full bg-border overflow-hidden",children:B.jsx("div",{className:"h-full bg-orange-400 rounded-full",style:{width:`${Math.min(c.weight*100,100)}%`}})})]})]},u))]})]},i.id))})]})}function Zj({projectId:n}){const[e,t]=Rn.useState("signals"),{data:s,isLoading:o,isError:r}=hw({queryKey:[`/api/projects/${n}/measurements/timeseries`],queryFn:async()=>{const l=await fetch(`${Pj}/api/projects/${n}/measurements/timeseries`,{headers:Cw()});if(!l.ok)throw new Error("Failed to load timeseries");return l.json()},staleTime:6e4}),i=s?.surveyUnits??[],a=[{id:"signals",label:"Formula Signals",icon:dw},{id:"neural",label:"Neural Models",icon:Cm},{id:"risk",label:"FSS Risk",icon:$m}];return B.jsxs("div",{className:"space-y-4",children:[B.jsxs("div",{children:[B.jsxs("div",{className:"flex items-center gap-2 flex-wrap",children:[B.jsx(wm,{className:"w-5 h-5 text-primary"}),B.jsx("h3",{className:"text-base font-display font-bold text-foreground",children:"Radiation Survey Analytics"}),B.jsx("span",{className:"text-[10px] font-mono text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-full",children:"5 models"})]}),B.jsx("p",{className:"text-xs text-muted-foreground mt-0.5",children:"RoC · Ulcer Index · DCA-BiLSTM · Bagging · CLAM · Random Forest FSS Risk"})]}),B.jsx("div",{className:"flex gap-1 p-1 rounded-xl bg-background/60 border border-border/60",children:a.map(l=>B.jsxs("button",{onClick:()=>t(l.id),className:`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-mono font-semibold transition-all ${e===l.id?"bg-primary/15 text-primary border border-primary/30":"text-muted-foreground hover:text-foreground"}`,children:[B.jsx(l.icon,{className:"w-3.5 h-3.5"}),B.jsx("span",{className:"hidden sm:block",children:l.label})]},l.id))}),o&&B.jsxs("div",{className:"flex items-center gap-2 py-6 text-muted-foreground",children:[B.jsx(vm,{className:"w-4 h-4 animate-spin"}),B.jsx("span",{className:"text-sm",children:"Loading measurement sequences…"})]}),r&&B.jsx("div",{className:"p-4 rounded-xl border border-red-400/20 bg-red-400/5 text-sm text-red-400",children:"Could not load measurement data."}),!o&&!r&&B.jsxs(B.Fragment,{children:[e==="signals"&&B.jsx(zj,{units:i}),e==="neural"&&B.jsx(Wj,{units:i}),e==="risk"&&B.jsx(Uj,{units:i})]})]})}export{Zj as default};
