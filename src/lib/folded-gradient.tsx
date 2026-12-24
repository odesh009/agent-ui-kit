import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx, useInView, useReducedMotion } from "./core";

/* Engine behind Apricot, Iris and Lagoon Gradient: noise warped twice, drawn with WebGL, on a loop without a seam */

export type GradientColors = [paper: string, light: string, mid: string, deep: string, accent: string];
export type FoldedGradientProps = {
  children?: ReactNode;
  colors?: GradientColors;
  /** Seconds per loop; 0 keeps a still frame */
  speed?: number;
  /** How strongly the color fades into the paper towards the top, 0–1 */
  fade?: number;
  /** 0–1 */
  intensity?: number;
  className?: string;
  style?: CSSProperties;
};
const NAMES = ["paper", "light", "mid", "deep", "accent"] as const;

const VERTEX = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
const FRAGMENT = `precision highp float;varying vec2 v;uniform float a,ratio,fade,power,seed;uniform vec3 c[5];
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.6+noise(p*2.03+7.1)*.28+noise(p*4.1+3.7)*.12;}
void main(){
 vec2 o=vec2(cos(a),sin(a));vec2 p=(v-.5)*vec2(ratio,1.)*1.7+seed;
 vec2 q=vec2(fbm(p+o*.35),fbm(p+vec2(5.2,1.3)-o.yx*.3));
 vec2 r=vec2(fbm(p+2.2*q+o.yx*.25+1.7),fbm(p+2.2*q-o*.3+9.2));
 float f=fbm(p+2.4*r);
 float body=smoothstep(.25,.75,f+(r.x-.5)*.35);
 vec3 col=mix(c[1],c[2],smoothstep(.1,.6,body));
 col=mix(col,c[3],smoothstep(.55,1.,body)*.85);
 col=mix(col,c[4],smoothstep(.5,.8,q.y)*.65);
 col+=(smoothstep(.45,.5,fract(f*3.))-smoothstep(.5,.75,fract(f*3.)))*.035;
 float top=mix(1.,1.-smoothstep(.25,1.,v.y+(q.x-.5)*.35),fade);
 col=mix(c[0],col,clamp(top*power*1.25,0.,1.));
 gl_FragColor=vec4(col+(hash(gl_FragCoord.xy)-.5)/255.,1.);}`;

/** Any CSS color as 0–1 channels */
function toRgb(color: string, context: CanvasRenderingContext2D) {
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = "#000";
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n / 255);
}

export function FoldedGradient({ prefix, light, dark, seed, children, colors, speed = 20, fade = 1, intensity = 0.75, className, style }: FoldedGradientProps & { prefix: string; light: GradientColors; dark: GradientColors; seed: number }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const inView = useInView(root);
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const angle = useRef(0.8);
  const still = reduced || speed <= 0;
  const key = colors?.join();

  useEffect(() => {
    const el = canvas.current;
    const host = root.current;
    if (!el || !host || !inView) return;
    const gl = el.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power", preserveDrawingBuffer: true });
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!gl || !probe) return setFailed(true);
    const program = gl.createProgram()!;
    const shaders = ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const).map(([type, source]) => { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); return s; });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return setFailed(true);
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const at = u("a");
    gl.uniform1f(u("fade"), fade);
    gl.uniform1f(u("power"), intensity);
    gl.uniform1f(u("seed"), seed);

    const draw = () => { gl.uniform1f(at, angle.current); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const paint = () => { const css = getComputedStyle(host); gl.uniform3fv(u("c"), NAMES.flatMap((n) => toRgb(css.getPropertyValue(`--ui-${prefix}-${n}`).trim(), probe))); draw(); };
    const resize = () => {
      // Soft shapes need few pixels: half resolution looks the same and costs a quarter
      const w = Math.max(1, Math.min(900, Math.round(host.clientWidth / 2)));
      const h = Math.max(1, Math.round((w * host.clientHeight) / Math.max(1, host.clientWidth)));
      el.width = w; el.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform1f(u("ratio"), w / h);
      draw();
    };
    paint();
    resize();
    const sizes = new ResizeObserver(resize);
    sizes.observe(host);
    // Follows a theme switch on <html> or <body>
    const theme = new MutationObserver(paint);
    for (const node of [document.documentElement, document.body]) theme.observe(node, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    let frame = 0;
    let before = 0;
    const loop = (now: number) => { if (before) angle.current = (angle.current + ((now - before) / 1000 / speed) * Math.PI * 2) % (Math.PI * 2); before = now; draw(); frame = requestAnimationFrame(loop); };
    if (!still) frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); sizes.disconnect(); theme.disconnect(); shaders.forEach((s) => gl.deleteShader(s)); gl.deleteProgram(program); gl.deleteBuffer(buffer); };
  }, [inView, still, speed, fade, intensity, key, prefix, seed]);

  const block = (set: GradientColors) => NAMES.map((n, i) => `--ui-${prefix}-${n}:${set[i]}`).join(";");
  const own = colors && Object.fromEntries(NAMES.map((n, i) => [`--ui-${prefix}-${n}`, colors[i]]));
  return (
    <div ref={root} className={cx("ax-fg", `ax-fg-${prefix}`, className)} style={{ ...own, ...style } as CSSProperties}>
      <style href="agentui-fg" precedence="default">{css}</style>
      <style href={`agentui-fg-${prefix}`} precedence="default">{`.ax-fg-${prefix}{${block(light)};background:linear-gradient(to top,var(--ui-${prefix}-mid),var(--ui-${prefix}-light) 45%,var(--ui-${prefix}-paper))}:where(.dark,[data-theme="dark"]) .ax-fg-${prefix}{${block(dark)}}`}</style>
      {!failed && <canvas ref={canvas} aria-hidden="true" />}
      <div className="ax-fg__content">{children}</div>
    </div>
  );
}
const css = `.ax-fg{position:relative;overflow:hidden;isolation:isolate}.ax-fg>canvas{position:absolute;z-index:-1;inset:0;width:100%;height:100%}.ax-fg__content{position:relative;height:100%}`;
