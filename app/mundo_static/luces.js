/* Spec 065 · Los programas de la tarjeta gráfica (GLSL). Aquí no hay lógica del mundo: solo cómo se pinta. */
import { HONDO } from './mates.js';
/* cuántos objetos se pueden mover a la vez: 340 caben en cualquier tarjeta; si la de este equipo da para más (casi todas), 460 */
const hueco = () => { try { const g = document.createElement('canvas').getContext('webgl2'), n = g.getParameter(g.MAX_UNIFORM_BLOCK_SIZE), x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return n; } catch (e) { return 0; } };
export const NOBJ = hueco() >= 460 * 48 ? 460 : 340, NMAT = 64, NLUZ = 10, SX = 8, SY = 3, SZ = 5;
const CAB = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp sampler3D;precision highp sampler2DShadow;precision highp samplerCube;
layout(std140) uniform Cam{mat4 VP,VPs,VPa,iVP,V;vec4 ojo,tpo,reso,opc,toq,toqd;};
`;
const OBJ = `layout(std140) uniform Objs{vec4 M[${NOBJ * 3}];};layout(std140) uniform Antes{vec4 Q[${NOBJ * 3}];};layout(std140) uniform Pars{vec4 R[${NOBJ}];};
layout(location=0) in vec3 p;layout(location=1) in vec4 n;layout(location=2) in vec2 uv;layout(location=3) in uvec4 mp;layout(location=4) in vec4 tinte;layout(location=5) in uvec2 ob;
vec3 Tm(uint i,vec4 q){int k=int(i)*3;return vec3(dot(M[k],q),dot(M[k+1],q),dot(M[k+2],q));}vec3 Ta(uint i,vec4 q){int k=int(i)*3;return vec3(dot(Q[k],q),dot(Q[k+1],q),dot(Q[k+2],q));}
/* el viento y el roce de la mano mueven lo que tiene «vaivén» (hojas, flecos, hierba) */
vec3 viento(vec3 a,float t,float k){vec3 w=vec3(sin(t*1.3+a.x*2.1+a.z*1.7)+.5*sin(t*2.9+a.z*5.),.25*sin(t*1.9+a.x*3.),cos(t*1.1+a.z*2.3+a.x)+.4*sin(t*3.7+a.x*6.))*.018*tpo.w;vec3 d=a-toq.xyz;float r=exp(-dot(d,d)*9.)*toq.w;return (w+(toqd.xyz*.10+normalize(d+1e-4)*.06)*r)*k;}
vec3 mundo(vec4 q){float w=float(mp.y)/255.;vec3 a=Tm(ob.x,q);if(w>0.)a=mix(a,Tm(ob.y,q),w);return a;}
`;
/** El cielo: degradado, sol, nubes a brochazos y estrellas. Lo ven la ventana, las sondas y los reflejos. */
const LUZ = `layout(std140) uniform Luz{mat4 SS,SL;vec4 sol,solC,cen,hor,sue,foco,focoC;vec4 Lp[${NLUZ}];vec4 Lc[${NLUZ}];vec4 gmin,ginv;};
float hs(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 cielo0(vec3 d){float y=max(d.y,0.);vec3 c=mix(hor.rgb,cen.rgb,pow(y,.42));float s=max(dot(d,sol.xyz),0.);c+=solC.rgb*(pow(s,5.)*.035+pow(s,48.)*.12);if(d.y<0.)c=mix(c*.6,sue.rgb,smoothstep(0.,-.08,d.y));return c;}
vec4 vog(int i,int n,float f){float r=sqrt((float(i)+.5)/float(n)),t=float(i)*2.399963+f;return vec4(cos(t),sin(t),0.,0.)*r;}
float ign(vec2 p,float f){p+=f*5.588238;return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
const SHV = `uniform sampler3D Kr,Kg,Kb;
vec3 rebote(vec3 P,vec3 N){vec3 c=clamp((P-gmin.xyz)*ginv.xyz,vec3(0),vec3(1))*vec3(${SX - 1}.,${SY - 1}.,${SZ - 1}.);c=(c+.5)/vec3(${SX}.,${SY}.,${SZ}.);vec4 n=vec4(1.,N),r=textureLod(Kr,c,0.),g=textureLod(Kg,c,0.),b=textureLod(Kb,c,0.);return max(vec3(dot(r,n),dot(g,n),dot(b,n)),vec3(0));}
`;
const OCT = `vec2 oct(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 e=n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);return e*.5+.5;}vec3 deoct(vec2 e){e=e*2.-1.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));float t=max(-n.z,0.);n.xy+=vec2(n.x>=0.?-t:t,n.y>=0.?-t:t);return normalize(n);}
`;
const MATS = `layout(std140) uniform Mats{vec4 MA[${NMAT}];vec4 MB[${NMAT}];vec4 MC[${NMAT}];};
`;
export const PANT = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(p*2.-1.,1.,1.);}`;

/* ── 1 · lo que se ve: color, relieve, brillo y movimiento de cada punto ── */
/** est: lo fijo ya viene colocado en su sitio (ni matrices ni movimiento); tri: sin uv; pelo: por capas. */
const DEF = ({ est = 0, tri = 0, pelo = 0 }) => `#define EST ${est}\n#define TRI ${tri}\n#define PELO ${pelo}\n`;
export const GV = (o = {}) => CAB + DEF(o) + OBJ + `uniform float capas,largo;uniform vec4 gelo;out vec3 vP,vN;out vec2 vU;out vec4 vT;flat out ivec2 vM;
#if !EST
out vec3 vA;
#endif
#if TRI
out vec3 vR,vRN;
#endif
#if PELO
out float vK;
#endif
void main(){if(R[ob.x].w<.5){gl_Position=vec4(2.,2.,2.,1.);return;}float va=float(mp.w)/255.;vec4 q=vec4(p,1.);
#if PELO
 float k=float(gl_InstanceID+1)/capas;vK=tinte.a<.05?9.:k;{float l=largo*tinte.a;q.xyz+=n.xyz*l*k;q.y-=l*k*k*gelo.x;q.z-=l*k*k*gelo.w;}va+=k*gelo.y;
#endif
#if EST
 vec3 a=p,N=n.xyz;if(va>0.)a+=viento(a,tpo.x,va);
#else
 vec3 a=mundo(q);float w=float(mp.y)/255.;vec3 b=Ta(ob.x,q);if(w>0.)b=mix(b,Ta(ob.y,q),w);if(va>0.){a+=viento(a,tpo.x,va);b+=viento(b,tpo.x-tpo.z,va);}vec4 z=vec4(n.xyz,0.);vec3 N=Tm(ob.x,z);if(w>0.)N=mix(N,Tm(ob.y,z),w);vA=b;
#endif
#if TRI
 vR=p;vRN=n.xyz;
#endif
 vP=a;vN=N;vU=uv*(1./1024.);vT=vec4(tinte.rgb,n.w);vM=ivec2(int(mp.x),int(ob.x));gl_Position=VP*vec4(a,1.);}`;
export const GF = (o = {}) => CAB + DEF(o) + MATS + OCT + `layout(std140) uniform Pars{vec4 R[${NOBJ}];};uniform sampler2DArray A,B;uniform float capas,largo;uniform vec4 gelo;in vec3 vP,vN;in vec2 vU;in vec4 vT;flat in ivec2 vM;
#if !EST
in vec3 vA;
#endif
#if TRI
in vec3 vR,vRN;
#endif
#if PELO
in float vK;
#endif
layout(location=0) out vec4 g0;layout(location=1) out vec4 g1;layout(location=2) out vec4 g2;layout(location=3) out vec2 g3;
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
#if TRI
float rui(vec3 x){vec3 i=floor(x),f=x-i;f*=f*(3.-2.*f);vec2 e=vec2(0,1);return mix(mix(mix(h13(i),h13(i+e.yxx),f.x),mix(h13(i+e.xyx),h13(i+e.yyx),f.x),f.y),mix(mix(h13(i+e.xxy),h13(i+e.yxy),f.x),mix(h13(i+e.xyy),h13(i+e.yyy),f.x),f.y),f.z);}
#endif
void main(){vec4 ma=MA[vM.x],mb=MB[vM.x],mc=MC[vM.x],r=R[vM.y];float ao=vT.a,ru=ma.a;vec3 N=normalize(vN);if(!gl_FrontFacing&&capas>-.5)N=-N;vec3 co=ma.rgb*vT.rgb;co*=co;
#if PELO
 /* cada celda es un mechón que se afina hacia la punta; dos rejillas giradas para que no se note ninguna. De lejos, mechones más gordos: así no chispea */
 vec3 w=abs(vRN);vec2 q=w.y>w.x&&w.y>w.z?vR.xz:w.x>w.z?vR.zy+7.3:vR.xy+3.1;q*=gelo.z;float ni=max(0.,floor(log2(max(length(fwidth(vR))*gelo.z,1e-3)*2.1)+.5));q/=exp2(ni);q+=.45*sin(q.yx*.83+1.7);float gr=.84+.30*sin(q.x*.23+sin(q.y*.19)*1.7)*sin(q.y*.27+1.1),me=-1.;vec3 az=vec3(.5);
 for(int k=0;k<2;k++){vec2 p=k==0?q:mat2(.8,.6,-.6,.8)*q*1.07+9.7,i=floor(p);vec3 h=vec3(h13(vec3(i,float(k)+2.)),h13(vec3(i,float(k)+9.)),h13(vec3(i,float(k)+23.)));vec2 d=fract(p)-.5-(h.yz-.5)*.5;float l=(.45+.55*h.x)*gr,e=.66*(1.-.8*vK/l)-length(d);if(vK<l&&e>me){me=e;az=h;}}
 if(me<0.)discard;float su=1./(1.+ni*.7);ao*=mix(.58,1.,smoothstep(0.,.7,vK));co*=mix(.80,1.22,vK)*(1.+(az.x-.5)*.34*su);co=mix(co,co*vec3(1.06,1.,.86),(az.y-.5)*su);N=normalize(N+(az-.5)*.55*su);
#else
 vec4 a,b;
#if TRI
 vec3 q=vR*mb.z,w=pow(abs(vRN),vec3(5.));w/=w.x+w.y+w.z;float l=mb.y;a=texture(A,vec3(q.zy,l))*w.x+texture(A,vec3(q.xz,l))*w.y+texture(A,vec3(q.xy,l))*w.z;vec4 bx=texture(B,vec3(q.zy,l)),by=texture(B,vec3(q.xz,l)),bz=texture(B,vec3(q.xy,l));b=bx*w.x+by*w.y+bz*w.z;
 vec3 d=vec3(0.,bx.y-.5,bx.x-.5)*w.x+vec3(by.x-.5,0.,by.y-.5)*w.y+vec3(bz.x-.5,bz.y-.5,0.)*w.z,rn=normalize(vRN),e=cross(rn,N);float c0=dot(rn,N);d=d*c0+cross(e,d)+e*dot(e,d)/(1.+max(c0,-.95));N=normalize(N+d*2.*mb.w);vec3 qp=vR,wn=abs(vRN);
#else
 vec2 u=vU*mb.z;a=texture(A,vec3(u,mb.y));b=texture(B,vec3(u,mb.y));if(mb.y>19.5)a.rgb*=a.rgb*.5;vec3 d1=dFdx(vP),d2=dFdy(vP);vec2 u1=dFdx(u),u2=dFdy(u);vec3 q2=cross(d2,N),q1=cross(N,d1),T=q2*u1.x+q1*u2.x,Bt=q2*u1.y+q1*u2.y;float im=max(dot(T,T),dot(Bt,Bt));if(im>1e-20){im=inversesqrt(im);vec2 nn=(b.xy*2.-1.)*mb.w;N=normalize(N+(T*nn.x+Bt*nn.y)*im);}vec3 qp=vP,wn=abs(normalize(vN));
#endif
 /* las pinceladas: mueven un poco el tono y la inclinación, y la luz se rompe en brochazos */
 vec2 up=wn.y>wn.x&&wn.y>wn.z?qp.xz:wn.x>wn.z?qp.zy+vec2(.37,.1):qp.xy+vec2(.71,.6);vec4 pa=texture(A,vec3(up*mc.z,15.)),pb=texture(B,vec3(up*mc.z,15.));float pi=opc.x*mc.w;
 co*=a.rgb*2.;co*=1.+(pa.r-.5)*.34*pi;co=mix(co,co*vec3(1.09,1.,.90),(pa.g-.5)*1.1*pi);vec3 tb=normalize(cross(N,vec3(.31,.91,.27))),bb=cross(N,tb);N=normalize(N+(tb*(pb.x-.5)+bb*(pb.y-.5))*.55*pi);
 ru=clamp(ma.a+(b.z-.5)*.5+(pa.r-.5)*.10*pi,.045,1.);ao*=mix(1.,b.a,.85);
#endif
 /* despintarse: r.y de 0 a 1 se le va el color y queda el boceto a lápiz; de 1 a 2, el boceto se deshace. r.y negativo: tinta por la que nadan colores. Solo para las figuras con huesos: el resto de la casa no lo paga */
#if TRI
 if(r.y>0.){vec3 z=vR;
  float f=rui(z*11.)*.60+rui(z*31.)*.28+rui(z*83.)*.12;float q=r.y>1.?rui(z*15.+3.)*.7+f*.3-(r.y-1.)*1.05:1.;if(q<0.)discard;float e=min(r.y,1.)*1.16-.06-f,m=smoothstep(0.,.02,e),bo=smoothstep(.08,0.,abs(e));
  float l=dot(N,vec3(.36,.80,.48)),nv=abs(dot(N,normalize(ojo.xyz-vP))),ra=smoothstep(.20,.08,abs(fract((z.x*.9+z.y+z.z*.7)*44.+.35*f)-.5))*smoothstep(.36,-.08,l),rb=smoothstep(.20,.08,abs(fract((z.x*.9-z.y+z.z*.7)*44.+.35*f)-.5))*smoothstep(-.10,-.50,l),li=smoothstep(.36,.20,nv+.10*(f-.5));
  float lu=dot(co,vec3(.30,.59,.11)),bd=smoothstep(.012,.075,fwidth(lu));vec3 pa=vec3(.96,.88,.70)*(1.-.80*bd)*(1.-.55*max(ra,rb)*smoothstep(.02,.10,lu))*(1.-.86*li)*(.66+.34*smoothstep(.06,.52,lu))*(.22+.78*smoothstep(.004,.034,lu))*(.25+.75*smoothstep(0.,.05,q));co=mix(co*(1.+.7*bo),pa,m);ru=mix(mix(ru,.10,bo),.92,m);}
 else if(r.y<0.){vec3 z=vR*1.9;
  z.y-=tpo.x*.13;float f=rui(z*1.7)+.5*rui(z*3.9+1.6*rui(z*2.1)),k=smoothstep(.27,.05,abs(fract(f*2.4+tpo.x*.04)-.5));float s=fract(f*1.35);vec3 h=mix(mix(vec3(.045,.10,.72),vec3(.66,.72,.86),smoothstep(.24,.34,s)),mix(vec3(.80,.40,.20),vec3(.035,.055,.21),smoothstep(.70,.82,s)),smoothstep(.46,.56,s));co=mix(co,h*.55,k*min(-r.y,1.)*.85);ru=mix(ru,.12,.6);}
#endif
 g0=vec4(sqrt(clamp(co,0.,1.)),ao);g1=vec4(oct(N),ru,1.);g2=vec4(max(mb.x,0.),clamp(mc.x*r.x/8.,0.,1.),max(-mb.x,0.)/16.,r.z/255.);
#if EST
 vec4 c=VPs*vec4(vP,1.),k=VPa*vec4(vP,1.);
#else
 vec4 c=VPs*vec4(vP,1.),k=VPa*vec4(vA,1.);
#endif
 g3=(c.xy/c.w-k.xy/k.w)*.5;}`;

/* ── 2 · sombras: solo la forma ── */
export const SV = CAB + OBJ + `uniform mat4 SM;void main(){vec4 q=vec4(p,1.);vec3 a=mundo(q);float va=float(mp.w)/255.;if(va>0.)a+=viento(a,tpo.x,va);gl_Position=SM*vec4(a,1.);if(R[ob.x].w<.5)gl_Position=vec4(2.,2.,2.,1.);}`;
export const SF = `#version 300 es
precision lowp float;void main(){}`;

/* ── 3 · luz rebotada: la escena sencilla vista desde cada sonda ── */
const PUNTOS = `vec3 puntos(vec3 P,vec3 N,vec3 v,float ru,float env){vec3 s=vec3(0);for(int i=0;i<${NLUZ};i++){if(Lc[i].a<=0.)continue;vec3 d=Lp[i].xyz-P;float l2=dot(d,d),r=Lp[i].w;if(l2>r*r)continue;float l=sqrt(l2),w=1.-l2*l2/(r*r*r*r);s+=Lc[i].rgb*Lc[i].a*max(dot(N,d/l)*(1.-env)+env,0.)*w*w/(l2+.02);}return s;}
`;
export const RV = CAB + OBJ + `uniform mat4 SM;out vec3 vP,vN;out vec4 vT;flat out ivec2 vM;void main(){vec4 q=vec4(p,1.);vec3 a=mundo(q);vP=a;vN=Tm(ob.x,vec4(n.xyz,0.));vT=tinte;vM=ivec2(int(mp.x),int(ob.x));gl_Position=SM*vec4(a,1.);if(R[ob.x].w<.5)gl_Position=vec4(2.,2.,2.,1.);}`;
export const RF = CAB + MATS + LUZ + SHV + PUNTOS + `layout(std140) uniform Pars{vec4 R[${NOBJ}];};uniform sampler2DShadow Ss,Sl;in vec3 vP,vN;in vec4 vT;flat in ivec2 vM;out vec4 o;
void main(){if(!gl_FrontFacing){o=vec4(0.,0.,0.,.5);return;}vec3 N=normalize(vN);vec4 ma=MA[vM.x];vec3 co=ma.rgb*vT.rgb;co*=co;float nl=max(dot(N,sol.xyz),0.),s=0.;if(nl>0.){vec4 q=SS*vec4(vP+N*.04,1.);vec3 c=q.xyz*.5+.5;s=all(lessThan(abs(q.xy),vec2(1)))?textureLod(Ss,vec3(c.xy,c.z-.002),0.):1.;}
 vec3 L=solC.rgb*sol.w*nl*s+rebote(vP+N*.1,N)+puntos(vP,N,N,1.,0.);if(focoC.a>0.){vec3 d=foco.xyz-vP;float l2=dot(d,d);vec4 q=SL*vec4(vP+N*.03,1.);vec3 c=q.xyz/q.w*.5+.5;float w=q.w>0.&&all(lessThan(abs(q.xy),vec2(q.w)))?textureLod(Sl,vec3(c.xy,c.z-.0015),0.):.25;L+=focoC.rgb*focoC.a*max(dot(N,d),0.)/sqrt(l2)*w/(l2+.05);}
 o=vec4(co*.94*L+co*MC[vM.x].x*R[vM.y].x,1.);}`;
/** De las seis caras a cuatro números por color, mezclando con lo que ya había para que la luz no dé saltos. */
export const HF = CAB + LUZ + `uniform sampler2D C;uniform vec3 ejeX[6],ejeY[6],ejeZ[6];uniform float lado,mz;uniform sampler3D Kr,Kg,Kb;uniform ivec3 cel;layout(location=0) out vec4 kr;layout(location=1) out vec4 kg;layout(location=2) out vec4 kb;
void main(){vec4 r=vec4(0),g=vec4(0),b=vec4(0);float t=0.,ma=0.;int L=int(lado);for(int f=0;f<6;f++)for(int j=0;j<L;j++)for(int i=0;i<L;i++){vec2 q=(vec2(i,j)+.5)/lado*2.-1.;float w=1./pow(1.+dot(q,q),1.5);vec3 d=normalize(ejeZ[f]+ejeX[f]*q.x+ejeY[f]*q.y);vec4 c=texelFetch(C,ivec2(i+f*L,j),0);if(c.a>.2&&c.a<.8){ma+=w;continue;}vec3 l=c.a<.2?cielo0(d)*gmin.w:c.rgb;l=min(l,vec3(24));vec4 h=vec4(1.,d*2.);r+=h*l.r*w;g+=h*l.g*w;b+=h*l.b*w;t+=w;}
 vec4 r0=texelFetch(Kr,cel,0),g0=texelFetch(Kg,cel,0),b0=texelFetch(Kb,cel,0);if(t<ma*1.2){/* sonda metida dentro de un mueble: copia a la de arriba */ivec3 u=ivec3(cel.x,cel.y<${SY - 1}?cel.y+1:cel.y-1,cel.z);r=texelFetch(Kr,u,0);g=texelFetch(Kg,u,0);b=texelFetch(Kb,u,0);t=1.;}kr=mix(r0,r/t,mz);kg=mix(g0,g/t,mz);kb=mix(b0,b/t,mz);}`;
/** Pasa el resultado a las texturas 3D (copiarlo directamente tardaba 9 ms por sonda). */
export const H3 = `#version 300 es
precision highp float;uniform sampler2D G0,G1,G2;uniform ivec2 de;layout(location=0) out vec4 a;layout(location=1) out vec4 b;layout(location=2) out vec4 c;void main(){a=texelFetch(G0,de,0);b=texelFetch(G1,de,0);c=texelFetch(G2,de,0);}`;
/** El cielo de fondo del cubo de reflejos. */
export const EF = CAB + LUZ + `uniform mat4 iM;uniform vec2 ta;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/ta*2.-1.;vec4 a=iM*vec4(u,1.,1.),b=iM*vec4(u,-1.,1.);o=vec4(cielo0(normalize(a.xyz/a.w-b.xyz/b.w))*mix(1.,gmin.w,.5),1.);}`;

/* ── 4 · rincones oscuros (oclusión), a media resolución ── */
export const AF = CAB + LUZ + OCT + `uniform sampler2D Z,G1;uniform int nm;out vec4 o;vec3 pos(vec2 u,float z){vec4 c=iVP*vec4(u*2.-1.,z*2.-1.,1.);return c.xyz/c.w;}
void main(){vec2 u=gl_FragCoord.xy*2.*reso.zw;float z=textureLod(Z,u,0.).r;if(z>=1.){o=vec4(1.);return;}vec3 P=pos(u,z),N=deoct(textureLod(G1,u,0.).xy);float d=distance(P,ojo.xyz),ra=.42,rp=clamp(ra*reso.y*.9/d,6.,90.),f=ign(gl_FragCoord.xy,tpo.y)*6.2832,s=0.,c=0.;P+=N*.004*d;
 for(int i=0;i<14;i++){if(i>=nm)break;vec2 w=vog(i,nm,f).xy*rp*reso.zw;vec2 q=u+w;if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1)))){c+=1.;continue;}vec3 e=pos(q,textureLod(Z,q,0.).r)-P;float l=dot(e,e),h=dot(e,N);s+=max(0.,h-.012*d*.25)/(l+.012)*max(0.,1.-l/(ra*ra))*.62;c+=1.;}
 float a=clamp(1.-2.1*s/c*ra,0.,1.);o=vec4(a,d/60.,0.,1.);}`;
export const AB = CAB + `uniform sampler2D C;uniform vec2 dir;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(C,0)-1;vec4 c=texelFetch(C,p,0);float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec4 q=texelFetch(C,clamp(p+ivec2(dir)*i,ivec2(0),m),0);float k=max(0.,1.-abs(q.g-c.g)*60./(.02+c.g*1.2))*(1.-abs(float(i))*.2);s+=q.r*k;w+=k;}o=vec4(s/w,c.g,0.,1.);}`;

/* ── 5 · rayos de sol en el aire, a un cuarto ── */
export const VF = CAB + LUZ + `uniform sampler2D Z;uniform sampler2DShadow Ss;uniform int nm;uniform float den;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy*4.*reso.zw;float z=textureLod(Z,u,0.).r;vec4 c=iVP*vec4(u*2.-1.,z*2.-1.,1.);vec3 P=c.xyz/c.w,d=P-ojo.xyz;float l=min(length(d),14.);d=normalize(d);float f=ign(gl_FragCoord.xy,tpo.y),st=l/float(nm),s=0.;for(int i=0;i<32;i++){if(i>=nm)break;vec3 q=ojo.xyz+d*st*(float(i)+f);vec4 e=SS*vec4(q,1.);if(any(greaterThan(abs(e.xy),vec2(1))))continue;float b=textureLod(Ss,vec3(e.xyz*.5+.5)-vec3(0.,0.,.001),0.);if(q.z<-3.3||abs(q.x)>6.1||q.y>3.3)b*=.12;s+=b*(.75+.5*sin(q.x*3.+tpo.x*.2+sin(q.y*4.-tpo.x*.13)*1.5)*sin(q.z*2.7+q.y*3.));}
 float m=dot(d,sol.xyz),g=.62,h=(1.-g*g)/pow(1.+g*g-2.*g*m,1.5)*.0796;o=vec4(solC.rgb*sol.w*s*st*den*(h+.035),1.);}`;

export const VB = CAB + `uniform sampler2D C;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(C,0)-1;vec3 s=vec3(0);for(int j=-2;j<2;j++)for(int i=-2;i<2;i++)s+=texelFetch(C,clamp(p+ivec2(i,j),ivec2(0),m),0).rgb;o=vec4(s/16.,1.);}`;

/* ── 6 · la luz: junta todo ── */
export const LF = CAB + LUZ + SHV + OCT + PUNTOS + `uniform sampler2D G0,G1,G2,Z,Ao,Vo,Hi,Sz;uniform sampler2DShadow Ss,Sl;uniform samplerCube Ev;uniform sampler2DArray A;uniform int nb,ns,nr;uniform vec3 evp;uniform float evn;out vec4 o;
vec3 pos(vec2 u,float z){vec4 c=iVP*vec4(u*2.-1.,z*2.-1.,1.);return c.xyz/c.w;}
float nubes(vec2 q){float f=0.,a=.55;for(int i=0;i<4;i++){f+=a*textureLod(A,vec3(q*.37,3.),1.).a;q=mat2(1.6,1.2,-1.2,1.6)*q+3.1;a*=.5;}return f*1.02;}
/* el mar de nubes visto desde arriba: copos redondos apretados unos contra otros, sobre bancos más grandes */
vec2 hz(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
float copo(vec2 p){vec2 i=floor(p),f=p-i;float d=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+.15+.7*hz(i+g)-f;d=min(d,dot(r,r));}return 1.-d;}
float banco(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hz(i).x,hz(i+vec2(1,0)).x,f.x),mix(hz(i+vec2(0,1)).x,hz(i+vec2(1,1)).x,f.x),f.y);}
float mar(vec2 q){float b=banco(q*.9)*.6+banco(q*2.1+7.)*.4;q+=vec2(b,1.-b)*.35;return .55*b+.42*copo(q*2.3)+.22*copo(q*5.1+3.7)+.11*copo(q*11.3+1.9);}
vec3 cielo(vec3 d){vec3 c=cielo0(d);if(d.y<0.){vec2 q=d.xz/(.16-d.y);vec4 w=textureLod(A,vec3(q*.17-tpo.x*.0009,15.),1.);q+=vec2(tpo.x*.004,0.);float f=mar(q),g=mar(q+normalize(sol.xz+1e-4)*.09);vec3 so=hor.rgb*.55+cen.rgb*.45,lu=hor.rgb*1.05+solC.rgb*(.16+.5*sol.w*.06);vec3 n=mix(so,lu,clamp(.46+(f-g)*1.7+(f-.80)*1.5+.14*(w.x-.5),0.,1.));return mix(hor.rgb,n,smoothstep(.0,.30,-d.y));}{vec2 q=d.xz/(max(d.y,0.)+.22);vec4 w=textureLod(A,vec3(q*.21+tpo.x*.0012,15.),1.);q+=(w.xy-.5)*.22;float f=nubes(q*.55+tpo.x*.004);float k=smoothstep(.60-.18*hor.w,.70-.05*hor.w,f+.05*w.x)*smoothstep(-.02,.16,d.y);float s=max(dot(d,sol.xyz),0.);vec3 n=mix(hor.rgb*.9+cen.rgb*.35,hor.rgb*1.15+solC.rgb*.30,smoothstep(.5,.75,w.x+.3*f));n+=solC.rgb*pow(s,8.)*.4;c=mix(c,n,k*.85);
  if(cen.a>0.){vec3 e=d*130.,i=floor(e);float h=hs(i);vec3 g=fract(e)-.5;float ma=clamp(cen.a-1.,0.,2.);c+=(1.-k)*cen.a*smoothstep(.994-.005*ma,1.,h)*smoothstep(.32+.06*ma,.0,length(g))*(.6+.4*sin(tpo.x*2.+h*900.))*vec3(1.,.95,.85)*1.6;}c+=(1.-k)*solC.rgb*smoothstep(.99930,.99955,s)*(cen.a>0.?3.:14.);}return c;}
float sombra(vec3 P,vec3 N,float nl,float f){vec4 e=SS*vec4(P+N*(.010+.03*(1.-nl)),1.);if(any(greaterThan(abs(e.xyz),vec3(1))))return 1.;vec3 c=e.xyz*.5+.5;float b=0.,n=0.,bi=.0007;for(int i=0;i<12;i++){if(i>=nb)break;float z=textureLod(Sz,c.xy+vog(i,nb,f).xy*.010,0.).r;if(z<c.z-bi){b+=z;n+=1.;}}if(n<.5)return 1.;if(n>float(nb)-.5&&c.z-b/n>.02)return 0.;float pe=clamp((c.z-b/n)*.115*solC.a,.0006,.013),s=0.;for(int i=0;i<20;i++){if(i>=ns)break;s+=textureLod(Ss,vec3(c.xy+vog(i,ns,f+1.).xy*pe,c.z-bi-pe*.12),0.);}return s/float(ns);}
float lampara(vec3 P,vec3 N,float f){vec4 q=SL*vec4(P+N*.02,1.);if(q.w<=0.||any(greaterThan(abs(q.xy),vec2(q.w))))return .22;vec3 c=q.xyz/q.w*.5+.5;float s=0.;for(int i=0;i<8;i++)s+=textureLod(Sl,vec3(c.xy+vog(i,8,f).xy*.006,c.z-.0009),0.);vec2 r=q.xy/q.w;return mix(.10,1.,s*.125*smoothstep(1.,.72,length(r)))+.12*smoothstep(.7,1.,length(r));}
vec3 ggx(vec3 N,vec3 v,vec3 l,float ru,vec3 f0){vec3 h=normalize(v+l);float a=ru*ru,nh=max(dot(N,h),0.),nv=max(dot(N,v),1e-3),nl=max(dot(N,l),0.),vh=max(dot(v,h),0.),d=nh*nh*(a*a-1.)+1.,k=a*.5+.03;float D=a*a/(3.1416*d*d+1e-6),G=1./(4.*(nv*(1.-k)+k)*(nl*(1.-k)+k));return (f0+(1.-f0)*pow(1.-vh,5.))*D*G*nl;}
vec3 envb(vec3 f0,float ru,float nv){vec4 r=ru*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;vec2 q=vec2(-1.04,1.04)*a+r.zw;return f0*q.x+q.y;}
vec3 fueraA(vec3 N){return mix(sue.rgb*.8,mix(hor.rgb,cen.rgb,.55)*1.05,N.y*.5+.5)+solC.rgb*sol.w*.018*(1.-abs(N.y));}
/* luz de relleno: el cielo que entra por todas partes, más clara por arriba */vec3 relleno(vec3 N){return foco.w*mix(mix(hor.rgb,vec3(1.,.86,.70),.55)*.62,mix(hor.rgb,vec3(1.),.45),N.y*.5+.5);}
float fuera(vec3 P){if(opc.w>.5)return 1.;vec3 a=gmin.xyz-vec3(.75,.5,.65)-P,b=P-gmin.xyz-1./ginv.xyz-vec3(.75,.5,.65);b.z-=${HONDO.toFixed(1)};return smoothstep(.0,.1,max(max(max(a.x,b.x),max(a.z,b.z)),b.y));}
vec3 reflejo(vec3 P,vec3 r,float ru,float fu){if(fu>.5)return mix(cielo0(r),fueraA(r),ru);P.z=min(P.z,gmin.z+1./ginv.z+.6);vec3 a=(gmin.xyz-vec3(.75,.5,.65)-P)/r,b=(gmin.xyz+1./ginv.xyz+vec3(.75,.5,.65)-P)/r,m=max(a,b);float t=min(min(m.x,m.y),m.z);vec3 q=P+r*max(t,.1)-evp;return textureLod(Ev,q,sqrt(ru)*evn).rgb;}
/* reflejos en el suelo: camina por lo que ya se ve en pantalla */
vec4 pantalla(vec3 P,vec3 r,float ru,float f){float t=.03+.05*f;vec3 q=P;for(int i=0;i<26;i++){if(i>=nr)break;q=P+r*t;vec4 c=VPs*vec4(q,1.);if(c.w<=0.)break;vec3 s=c.xyz/c.w*.5+.5;if(any(lessThan(s.xy,vec2(0)))||any(greaterThan(s.xy,vec2(1))))break;float z=textureLod(Z,s.xy,0.).r;if(z<s.z){float dz=distance(pos(s.xy,z),ojo.xyz)-distance(q,ojo.xyz);if(dz>-.28-.06*t){vec4 h=VPa*vec4(q,1.);vec2 u=h.xy/h.w*.5+.5;vec2 b=smoothstep(vec2(0),vec2(.09),u)*smoothstep(vec2(1),vec2(.91),u);return vec4(min(textureLod(Hi,u,0.).rgb,vec3(6)),b.x*b.y*smoothstep(5.5,2.5,t));}}t*=1.27;t+=.02;}return vec4(0);}
void main(){ivec2 px=ivec2(gl_FragCoord.xy);vec2 u=gl_FragCoord.xy*reso.zw;float z=texelFetch(Z,px,0).r;vec3 P=pos(u,z),e=P-ojo.xyz;float d=length(e);vec3 v=-e/d,vo=textureLod(Vo,u,0.).rgb;if(z>=1.){o=vec4(cielo(-v)*ginv.w+vo,1.);return;}
 vec4 a=texelFetch(G0,px,0),b=texelFetch(G1,px,0),c=texelFetch(G2,px,0);vec3 co=a.rgb*a.rgb,N=deoct(b.xy);float ru=b.z,me=c.r,em=c.g*8.,ti=floor(c.b*16.+.5),f=ign(gl_FragCoord.xy,tpo.y)*6.2832,ao=a.a*max(textureLod(Ao,u,0.).r,ti==4.?.42:ti==2.?.25:0.);float nv=max(dot(N,v),.02);if(dot(N,v)<0.)N=normalize(N+v*(.02-dot(N,v)));vec3 f0=mix(vec3(.04),co,me),df=co*(1.-me);
 float fu=fuera(P);bool tela=ti==1.,piel=ti==2.,fina=ti==3.,pelo=ti==4.;float en=tela?.18:piel?.22:pelo?.35:0.;vec3 L=vec3(0),S=vec3(0);
 /* sol o luna */float nl=dot(N,sol.xyz),sh=1.;if(sol.w>0.){if(nl>-.3||fina||pelo)sh=sombra(P,N,max(nl,0.),f);/* dentro de casa los ojos se acostumbran: el sol directo no quema el suelo */vec3 k=solC.rgb*sol.w*sh*(P.z>-3.27&&P.z<3.7&&abs(P.x)<6.05?.58:1.);vec3 w=vec3(max(nl,0.));if(piel){w=max((vec3(nl)+vec3(.38,.20,.14))/vec3(1.38,1.20,1.14),0.);w*=mix(w,vec3(1.),smoothstep(0.,.5,nl));}else if(en>0.)w=vec3(max((nl+en)/(1.+en),0.));L+=k*w;if(fina)L+=k*max(-nl,0.)*vec3(1.,.98,.72)*.85;if(pelo)L+=k*pow(max(dot(-v,sol.xyz),0.),6.)*.8;S+=k*ggx(N,v,sol.xyz,max(ru,.12),f0)*(pelo?.35:1.);}
 /* la lámpara grande */if(focoC.a>0.){vec3 l=foco.xyz-P;float l2=dot(l,l);l/=sqrt(l2);float w=lampara(P,N,f);vec3 k=focoC.rgb*focoC.a*w/(l2+.05);float n=dot(N,l);L+=k*max((n+en)/(1.+en),0.);if(fina)L+=k*max(-n,0.)*.5;S+=k*ggx(N,v,l,max(ru,.2),f0);}
 /* las pequeñas */for(int i=0;i<${NLUZ};i++){if(Lc[i].a<=0.)continue;vec3 l=Lp[i].xyz-P;float l2=dot(l,l),r=Lp[i].w;if(l2>r*r)continue;l/=sqrt(l2);float w=1.-l2*l2/(r*r*r*r);w*=w/(l2+.02);vec3 k=Lc[i].rgb*Lc[i].a*w*mix(1.,ao,.6);L+=k*max((dot(N,l)+en)/(1.+en),0.);S+=k*ggx(N,v,l,max(ru,.25),f0);}
 /* lo que rebota */vec3 ir=fu>=1.?fueraA(N):mix(rebote(P+N*.16,N)+relleno(N),fueraA(N),fu);if(fina)ir=mix(ir,fu>=1.?fueraA(-N):rebote(P-N*.1,-N)+relleno(-N),.4);if(piel)ir=mix(ir,ir*vec3(1.10,.97,.92),.6);vec3 oc=pow(vec3(ao),mix(vec3(1.25),vec3(1.),co)*1.15);L+=ir*oc;
 vec3 r=reflect(-v,N);float so=clamp(pow(nv+ao,exp2(-16.*ru-1.))-1.+ao,0.,1.);vec3 re=reflejo(P,normalize(mix(r,N,ru*ru*.5)),ru,fu)*so;if(nr>0&&ru<.52&&N.y>.6&&P.y<.12){vec4 q=pantalla(P,normalize(r+(fract(vec3(f*1.7,f*3.1,f*5.3))-.5)*ru*ru*.35),ru,fract(f*.159));re=mix(re,q.rgb,q.a);}S+=re*envb(f0,ru,nv)*(tela?.4:pelo?.3:1.);
 if(tela){float s=pow(1.-nv,3.5);L+=(ir*oc+solC.rgb*sol.w*sh*max(nl,0.)*.35)*s*.9;}
 vec3 x=df*L+S+co*em;/* el aire: lo lejano se azula un poco */float ni=1.-exp(-max(d-9.,0.)*.016*sue.a*(fu>.5||d>16.?1.:.12));x=mix(x,hor.rgb*.8+cen.rgb*.2,ni)*mix(1.,ginv.w,fu);o=vec4(x+vo,1.);}`;

/* ── 7 · cristal, motas y agua: encima, mezclado ── */
export const TV = GV();
export const TF = CAB + MATS + LUZ + `layout(std140) uniform Pars{vec4 R[${NOBJ}];};uniform samplerCube Ev;uniform vec3 evp;uniform float evn;in vec3 vP,vN;in vec4 vT;flat in ivec2 vM;out vec4 o;
void main(){vec4 ma=MA[vM.x];float em=MC[vM.x].x;if(em>0.){/* luz que flota: la lluvia y el arcoíris. Las gotas que pasan rozando el ojo casi no se ven */float k=vT.a*R[vM.y].x*mix(1.,.10+.90*smoothstep(.8,6.,distance(ojo.xyz,vP)),R[vM.y].y);vec3 e=ma.rgb*vT.rgb;o=vec4(e*e*em*k,MC[vM.x].w*k);return;}vec3 N=normalize(vN),v=normalize(ojo.xyz-vP);if(dot(N,v)<0.)N=-N;float nv=max(dot(N,v),.02),f=.04+.96*pow(1.-nv,5.);vec3 r=reflect(-v,N),c=textureLod(Ev,vP+r*3.-evp,ma.a*evn).rgb;float s=pow(max(dot(r,sol.xyz),0.),420.)*sol.w*2.5;float ir=MC[vM.x].y;if(ir>0.){/* jabón: el grosor de la película decide el color; los dos brillos son la ventana y su reflejo */vec3 rr=vec3(V[0][0],V[1][0],V[2][0]),uu=vec3(V[0][1],V[1][1],V[2][1]);float g=1.25+.85*N.y+.30*sin(N.x*5.+tpo.x*.8+2.*sin(N.z*4.-tpo.x*.5)),ct=sqrt(1.-(1.-nv*nv)*.565),bo=pow(1.-nv,1.9);vec3 fi=.5-.5*cos(6.2832*g*ct*vec3(1.,1.21,1.44)),re=(.25+.75*fi)*(.06+1.15*bo)*ir;float hl=smoothstep(.945,.985,dot(N,normalize(v*.72-rr*.46+uu*.56)))+.45*smoothstep(.975,.992,dot(N,normalize(v*.70+rr*.52-uu*.50)));if(!gl_FrontFacing)hl*=.18;vec3 am=.5*cen.rgb+.5*hor.rgb+.18;o=vec4(c*re*1.5+fi*am*(.10+1.1*bo)+am*hl*1.6+solC.rgb*s*.8,clamp(.03+.55*bo+.5*hl,0.,.9));return;}vec3 t=ma.rgb*vT.rgb;float al=clamp(MC[vM.x].w+f,0.,1.);o=vec4(c*f+solC.rgb*s+t*t*MC[vM.x].w*(.5*cen.rgb+.4*hor.rgb+.15),al);}`;
/* La sombra se mira en cada punto y no en cada vértice: en alguna tarjeta, consultar el mapa de sombras desde los vértices la cuelga. */
export const CV = CAB + `layout(location=0) in vec4 a;layout(location=1) in vec4 b;out vec2 q;flat out vec4 c;flat out vec3 mo;void main(){vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=e;c=b;mo=a.xyz;vec3 r=vec3(V[0][0],V[1][0],V[2][0]),u=vec3(V[0][1],V[1][1],V[2][1]);gl_Position=VP*vec4(a.xyz+(r*e.x+u*e.y)*a.w,1.);}`;
export const CF = CAB + LUZ + `uniform sampler2DShadow Ss;in vec2 q;flat in vec4 c;flat in vec3 mo;out vec4 o;void main(){float r=dot(q,q);if(r>1.)discard;float k=1.-r;k*=k;vec3 e=c.rgb*max(c.a,0.);if(c.a<0.){vec4 s=SS*vec4(mo,1.);e=solC.rgb*sol.w*.35*-c.a*textureLod(Ss,s.xyz*.5+.5-vec3(0.,0.,.001),0.);}o=vec4(e*k,0.);}`;

/* ── 8 · suaviza en el tiempo ── */
export const XF = CAB + `uniform sampler2D C,Hi,G3,Z;uniform float mez;out vec4 o;vec3 yc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 rg(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 it(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=ivec2(reso.xy)-1;vec2 u=gl_FragCoord.xy*reso.zw;vec3 a=vec3(0),b=vec3(0),c=vec3(0);float zm=1.;ivec2 zp=p;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 q=clamp(p+ivec2(i,j),ivec2(0),m);vec3 x=yc(tm(max(texelFetch(C,q,0).rgb,vec3(0))));a+=x;b+=x*x;if(i==0&&j==0)c=x;float z=texelFetch(Z,q,0).r;if(z<zm){zm=z;zp=q;}}
 vec2 ve;if(zm>=1.){vec4 w=iVP*vec4(u*2.-1.,1.,1.);w/=w.w;vec4 s=VPs*w,h=VPa*w;ve=(s.xy/s.w-h.xy/h.w)*.5;}else ve=texelFetch(G3,zp,0).xy;vec2 h=u-ve;if(mez>=1.||any(lessThan(h,vec2(0)))||any(greaterThan(h,vec2(1)))){o=vec4(it(rg(c)),1.);return;}
 a/=9.;b=sqrt(max(b/9.-a*a,vec3(0)));/* historia con filtro nítido de 5 lecturas */vec2 s=h*reso.xy,t1=floor(s-.5)+.5,f=s-t1,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t0=(t1-1.)*reso.zw,t3=(t1+2.)*reso.zw,t12=(t1+w2/w12)*reso.zw;vec4 x=vec4(textureLod(Hi,vec2(t12.x,t0.y),0.).rgb,1.)*w12.x*w0.y+vec4(textureLod(Hi,vec2(t0.x,t12.y),0.).rgb,1.)*w0.x*w12.y+vec4(textureLod(Hi,t12,0.).rgb,1.)*w12.x*w12.y+vec4(textureLod(Hi,vec2(t3.x,t12.y),0.).rgb,1.)*w3.x*w12.y+vec4(textureLod(Hi,vec2(t12.x,t3.y),0.).rgb,1.)*w12.x*w3.y;
 vec3 y=yc(tm(max(x.rgb/x.a,vec3(0)))),d=y-a,k=abs(d/(b*1.25+1e-4));float mx=max(k.x,max(k.y,k.z));if(mx>1.)y=a+d/mx;float vl=length(ve*reso.xy),al=clamp(mez+vl*.012,mez,.35);o=vec4(it(rg(mix(y,c,al))),1.);}`;

/* ── 9 · resplandor, profundidad de campo y el cuadro final ── */
export const BD = CAB + `uniform sampler2D C;uniform float um;out vec4 o;vec3 t(vec2 u){return min(textureLod(C,u,0.).rgb,vec3(30));}void main(){vec2 e=1./vec2(textureSize(C,0)),u=gl_FragCoord.xy*2.*e;vec3 c=t(u)*.125+(t(u+vec2(-2,-2)*e)+t(u+vec2(2,-2)*e)+t(u+vec2(-2,2)*e)+t(u+vec2(2,2)*e))*.03125+(t(u+vec2(0,-2)*e)+t(u+vec2(-2,0)*e)+t(u+vec2(2,0)*e)+t(u+vec2(0,2)*e))*.0625+(t(u-e)+t(u+vec2(e.x,-e.y))+t(u+vec2(-e.x,e.y))+t(u+e))*.125;if(um>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(um*.6,um*1.6,l);}o=vec4(c,1.);}`;
export const BU = CAB + `uniform sampler2D C;uniform float k;out vec4 o;void main(){vec2 e=1./vec2(textureSize(C,0)),u=gl_FragCoord.xy*.5*e;vec3 c=textureLod(C,u,0.).rgb*4.;for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;c+=textureLod(C,u+d*e,0.).rgb+textureLod(C,u+(i<2?vec2(d.x,0.):vec2(0.,d.x))*e,0.).rgb*2.;}o=vec4(c/16.*k,1.);}`;
export const DF = CAB + `uniform sampler2D C,Z;uniform vec4 fo;out vec4 o;float di(vec2 u){vec4 c=iVP*vec4(u*2.-1.,textureLod(Z,u,0.).r*2.-1.,1.);return distance(c.xyz/c.w,ojo.xyz);}float co(float d){return clamp(abs(d-fo.x)/d*fo.y,0.,1.)*smoothstep(fo.z,fo.z*3.,abs(d-fo.x));}void main(){vec2 u=gl_FragCoord.xy*2.*reso.zw;float d=di(u),r=co(d);vec3 s=textureLod(C,u,0.).rgb;float w=1.;for(int i=0;i<22;i++){float a=float(i)*2.399963,q=sqrt((float(i)+.5)/22.);vec2 e=vec2(cos(a),sin(a))*q*vec2(reso.y*reso.z,1.)*.021;float dd=di(u+e),rr=co(dd);if(dd>d)rr=min(rr,r);float k=smoothstep(q-.12,q,rr);s+=min(textureLod(C,u+e*max(r,rr),0.).rgb,vec3(12))*k;w+=k;}o=vec4(s/w,r);}`;
export const FF = CAB + `uniform sampler2D C,Bl,Df,G2;uniform sampler2DArray A;uniform vec4 gr0,gr1,sel;uniform vec2 sal;uniform float fx;out vec4 o;
vec3 tono(vec3 x){x*=gr0.x;/* curva suave que no quema los colores vivos */float p=max(x.r,max(x.g,x.b));vec3 y=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);float q=p*(2.51*p+.03)/(p*(2.43*p+.59)+.14);vec3 h=x/max(p,1e-4)*q;return clamp(mix(y,h,.45),0.,1.);}
vec3 col(vec2 u){vec3 c=textureLod(C,u,0.).rgb;if(fx>0.){vec4 d=textureLod(Df,u,0.);c=mix(c,d.rgb,smoothstep(.03,.25,d.a));}return c;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}const vec2 ABA[5]=vec2[5](vec2(.3,.2),vec2(1.6,.35),vec2(.45,1.25),vec2(1.9,1.35),vec2(3.1,.7));
void main(){vec2 u=gl_FragCoord.xy/sal,e=reso.zw;vec4 pi=texture(A,vec3(gl_FragCoord.xy/sal.y*2.3*vec2(1.,1.),15.));vec3 c=col(u);float k=opc.x;
 /* pintura: cuatro abanicos girados según la pincelada; gana el más liso */if(k>.02&&opc.y>0.){float an=(pi.g-.5)*2.4+.6;mat2 r=mat2(cos(an),sin(an),-sin(an),cos(an));vec3 mc=c;float mv=1e9;c=sqrt(max(c,vec3(0)));for(int q=0;q<4;q++){vec2 s=vec2(q&1,q>>1)*2.-1.;vec3 a=vec3(0),b=vec3(0);for(int j=0;j<5;j++){vec2 w=r*(ABA[j]*s)*(.55+.75*k);vec3 t=sqrt(max(col(u+w*e),vec3(0)));a+=t;b+=t*t;}a/=5.;b=abs(b/5.-a*a);float vv=b.r+b.g+b.b;if(vv<mv){mv=vv;mc=a;}}float ti=floor(textureLod(G2,u,0.).b*16.+.5);float cu=ti==2.?.35:1.;c=mix(c,mc,clamp(k*1.25,0.,.92)*cu);c*=c;}
 else{/* sin pintura: un poco de nitidez */vec3 n=(col(u+vec2(e.x,0.))+col(u-vec2(e.x,0.))+col(u+vec2(0.,e.y))+col(u-vec2(0.,e.y)))*.25;c=max(c+(c-n)*.35,vec3(0));}
 c+=textureLod(Bl,u,0.).rgb*gr0.y;c=tono(c);float l=lum(c);c=mix(vec3(l),c,gr0.z);c=mix(c*gr1.rgb,c,smoothstep(0.,.55,l));c=mix(c,c*vec3(1.035,1.005,.955),smoothstep(.45,1.,l)*gr0.w);
 vec2 q=u-.5;q.x*=sal.x/sal.y*.75;c*=1.-gr1.a*smoothstep(.28,1.05,length(q)*1.35);c*=1.+(pi.a-.55)*.075*k;c=pow(c,vec3(1./2.2));
 /* lo que vas a tocar, con un borde de luz */if(sel.x>0.){ivec2 p=ivec2(u*reso.xy);float id=sel.x/255.;vec2 m=reso.xy-1.;float a=abs(texelFetch(G2,p,0).a-id)<.002?1.:0.,s=0.;for(int i=0;i<12;i++){float t=float(i)*.5236;s+=abs(texelFetch(G2,ivec2(clamp(vec2(p)+vec2(cos(t),sin(t))*2.6,vec2(0),m)),0).a-id)<.002?1.:0.;}s/=12.;float b=smoothstep(.0,.35,s)*(1.-a)+a*smoothstep(1.,.6,s)*.8;c=mix(c,vec3(1.,.86,.52),b*sel.y);c+=a*sel.y*.055*vec3(1.,.85,.5);}
 c+=(fract(52.98*fract(dot(gl_FragCoord.xy+tpo.y,vec2(.0671,.00584))))-.5)/255.;o=vec4(mix(c,vec3(.055,.06,.10),sel.z),1.);}`;
/** Qué hay debajo del dedo: sitio en el mundo y número de objeto. */
export const KF = CAB + `uniform sampler2D Z,G2;uniform vec2 en;out vec4 o;void main(){float z=textureLod(Z,en,0.).r;vec4 c=iVP*vec4(en*2.-1.,z*2.-1.,1.);o=vec4(c.xyz/c.w,z>=1.?0.:floor(texelFetch(G2,ivec2(en*reso.xy),0).a*255.+.5));}`;
