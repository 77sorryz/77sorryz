// Refaz as imagens do perfil a partir da pasta do portfólio: node scripts/imagens.mjs ../portfolio
// Só alguns cartazes, sem refazer o banner: node scripts/imagens.mjs ../portfolio smart7,kaze
// Lê os projetos (lista P) de site/index.html e as telas de site/fotos. Precisa de ffmpeg e do Playwright
// (PLAYWRIGHT_EM=<pasta de um projeto que já tenha o Playwright instalado>, se ele não estiver aqui).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const portfolio = path.resolve(process.argv[2] ?? "../portfolio");
const so = process.argv[3]?.split(",");
const saida = path.resolve("assets");
const { chromium } = createRequire(path.resolve(process.env.PLAYWRIGHT_EM ?? ".", "package.json"))("playwright");
const site = fs.readFileSync(path.join(portfolio, "site/index.html"), "utf8");
const P = Function(`return ${site.match(/const P=(\[[\s\S]*?\n\]);/)[1]}`)();
// frases que no perfil são diferentes das do portfólio
const FRASES = {
  smart7: { linhas: ["sua loja", "inteira", "cabe aqui."], linhasC: ["sua loja inteira", "cabe aqui."] },
};
for (const p of P) Object.assign(p, FRASES[p.id]);
const foto = (n) => pathToFileURL(path.join(portfolio, "site/fotos", `${n}.webp`)).href;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "perfil-"));
const FONTE = "https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,400..900&display=block";

// larga: tela inteira cortada na borda; x, y e l (largura) em px do cartaz de 840. alta: a tela de celular.
const TELA = {
  smart7: { larga: "smart7-caixa", l: 800, alta: "smart7-caixa-alto" },
  kaze: { larga: "kaze-conversa", l: 800, alta: "kaze-conversa-alto" },
  ensaio: { larga: "ensaio-maestro", l: 800, alta: "ensaio-celular-alto" },
  margem: { larga: "margem-inicio", l: 760, alta: "margem-inicio-alto" },
  orla: { larga: "orla-dividida", l: 700, alta: "orla-inicio-alto" },
  hub: { larga: "hub-teclado", l: 740, alta: "hub-teclado-alto" },
};

const b = await chromium.launch();
const webp = (png, nome, q = 84) =>
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", png, "-c:v", "libwebp", "-quality", String(q), "-compression_level", "6", path.join(saida, nome)]);

async function foto2x(html, w, h, dpr, nome) {
  const arq = path.join(tmp, `${nome}.html`), png = path.join(tmp, `${nome}.png`);
  fs.writeFileSync(arq, html);
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await p.goto(pathToFileURL(arq).href, { waitUntil: "networkidle" });
  await p.evaluate(async () => {
    await document.fonts.load("850 80px Anybody", "sorry"); await document.fonts.ready;
    if (!document.fonts.check("850 80px Anybody")) throw new Error("a fonte Anybody não carregou");
    await Promise.all([...document.images].map((i) => i.decode()));
    // cada linha estica até a largura da coluna, como no site
    for (const s of document.querySelectorAll("h1 span")) {
      const alvo = s.parentElement.clientWidth;
      let a = 50, z = 150;
      for (let i = 0; i < 14; i++) { const m = (a + z) / 2; s.style.fontVariationSettings = `"wdth" ${m}`; s.offsetWidth > alvo ? (z = m) : (a = m); }
      s.style.fontVariationSettings = `"wdth" ${a}`;
      if (s.offsetWidth > alvo + 1) s.style.fontSize = `${(parseFloat(getComputedStyle(s).fontSize) * alvo) / s.offsetWidth}px`;
    }
  });
  await p.screenshot({ path: png, omitBackground: true });
  await p.close();
  return png;
}

/* ---------- cartazes ---------- */
const linhas = (p, cel) => ["sorry,", ...(cel ? p.linhasC : p.linhas)].map((l) => `<span>${l}</span>`).join("");
const base = (p) => `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${FONTE}"><style>
*{box-sizing:border-box;margin:0}body{background:none}
.c{position:relative;overflow:hidden;border-radius:10px;background:${p.cor[0]};color:${p.cor[1]};width:100vw;height:100vh}
h1{font-family:Anybody;font-weight:850;line-height:.98;white-space:nowrap}h1 span{display:block;width:max-content}
img{position:absolute;display:block}b{position:absolute;left:28px;bottom:24px;font:560 24px/1 Anybody;font-variation-settings:'wdth' 88}`;
for (const p of P) if (!TELA[p.id]) throw new Error(`${p.id}: falta escolher a tela dele em TELA`);
await Promise.all(P.filter((p) => !so || so.includes(p.id)).map(async (p) => {
  const t = TELA[p.id];
  const largo = await foto2x(`${base(p)}h1{position:absolute;left:28px;top:22px;width:236px;font-size:58px}
    img{left:292px;top:28px;width:${t.l}px;border-radius:10px}</style><div class="c"><h1>${linhas(p)}</h1><b>${p.nome}</b><img src="${foto(t.larga)}"></div>`, 840, 400, 2, `${p.id}-largo`);
  webp(largo, `${p.id}.webp`);
  const cel = await foto2x(`${base(p)}.c{display:flex;flex-direction:column;gap:16px;padding:16px 18px 0}h1{font-size:${p.linhasC.length > 1 ? 50 : 58}px}
    img{position:static;width:100%;border-radius:10px 10px 0 0}</style><div class="c"><h1>${linhas(p, true)}</h1><img src="${foto(t.alta)}"></div>`, 390, 480, 2.5, `${p.id}-celular`);
  webp(cel, `${p.id}-celular.webp`);
}));

if (so) {
  await b.close();
  fs.rmSync(tmp, { recursive: true });
  process.exit();
}

/* ---------- banner: o corredor de telas passa por dentro do "o" ---------- */
const LETRAS = "M117.47 412.92Q163.97 412.92 182.65 392.13Q201.33 371.34 201.33 316.9Q201.33 274.54 188.96 254.21Q176.58 233.89 151.16 227.88Q127.19 221.3 119.69 218.25Q112.19 215.2 112.19 193.94Q112.19 180.58 112.39 172.85Q112.59 165.12 116.41 165.12Q120.43 165.12 120.41 177.16Q120.38 189.19 120.38 213.39L200.8 213.39Q200.8 148.79 182.1 128.08Q163.39 107.36 116.41 107.36Q69.13 107.36 50.56 127.89Q32 148.42 32 195.07Q32 239.47 42.12 260.65Q52.24 281.82 80.66 288.83Q105.71 295.59 113.42 300.17Q121.13 304.74 121.13 325.94Q121.13 340.14 121 347.65Q120.86 355.16 117.01 355.16Q112.99 355.16 112.89 344.56Q112.79 333.96 112.79 306.52L32.15 306.52Q32.15 371.87 51.08 392.4Q70.01 412.92 117.47 412.92ZM400.8 413.24Q474.75 413.24 524.05 376.32Q573.34 339.4 573.34 262.56Q573.34 185.35 524.05 148.94Q474.75 112.53 400.8 112.53Q326.97 112.53 277.62 148.94Q228.27 185.35 228.27 262.56Q228.27 339.4 277.62 376.32Q326.97 413.24 400.8 413.24ZM400.8 386.66Q345.62 386.66 306.59 357.37Q267.55 328.08 267.55 262.82Q267.55 197.22 306.59 168.17Q345.62 139.11 400.8 139.11Q456.09 139.11 495.07 168.17Q534.06 197.22 534.06 262.82Q534.06 328.08 495.07 357.37Q456.09 386.66 400.8 386.66ZM687.06 259.97L764.94 259.97Q764.94 186.45 764.73 146.7Q764.51 106.94 719.87 106.94Q692.36 106.94 670.5 125.45Q648.64 143.97 648.64 197.23L678.62 199.59Q678.62 188.11 679.07 176.52Q679.52 164.92 683.24 164.92Q687.06 164.92 687.06 177.72Q687.06 190.52 687.06 259.97ZM600.28 410.99L678.62 410.99L678.62 149.77L658.04 109.5L600.28 109.5L600.28 410.99ZM882.9 259.97L960.78 259.97Q960.78 186.45 960.57 146.7Q960.36 106.94 915.71 106.94Q888.2 106.94 866.34 125.45Q844.48 143.97 844.48 197.23L874.46 199.59Q874.46 188.11 874.91 176.52Q875.36 164.92 879.08 164.92Q882.9 164.92 882.9 177.72Q882.9 190.52 882.9 259.97ZM796.12 410.99L874.46 410.99L874.46 149.77L853.88 109.5L796.12 109.5L796.12 410.99ZM1003.42 410.99L1137.05 410.99L1162.78 109.5L1081.25 109.5L1070.27 347.4L1069.29 347.4L1057.28 109.5L976.26 109.5L1003.42 410.99ZM991.48 526.03Q1052.44 526.03 1091.5 505.57Q1130.57 485.1 1137.05 410.99L1066.83 410.99Q1064.02 446.21 1045.84 456.68Q1027.66 467.14 991.48 467.14L991.48 526.03ZM1168.49 351.21L1168.49 410.99L1247.99 410.99L1247.99 351.21L1168.49 351.21Z";
const R = 1.9, W = 720, H = 670, D = 760, FUNDO = D * (R - 1);
const aneis = await Promise.all(P.map(async (p) => {
  const t = TELA[p.id], fs3 = [t.larga, ...fs.readdirSync(path.join(portfolio, "site/fotos")).filter((f) => f.startsWith(`${p.id}-`) && !f.includes("-alto")).map((f) => f.slice(0, -5)).filter((n) => n !== t.larga)];
  const par = (i) => `<img src="${foto(fs3[i % fs3.length])}">`;
  const fundo = FUNDO * 1.03;
  const png = await foto2x(`<!doctype html><style>*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;overflow:hidden;background:none;perspective:${D}px;perspective-origin:50% 50%}
    div{position:absolute;background:${p.cor[0]};display:flex;padding:74px 84px;overflow:hidden}img{flex:1;min-width:0;min-height:0;object-fit:cover;object-position:0 0;border-radius:10px}
    .e,.d{top:0;width:${fundo}px;height:${H}px;flex-direction:column}.t,.b{left:0;width:${W}px;height:${fundo}px}
    .e{left:0;transform-origin:0 50%;transform:rotateY(90deg)}.d{right:0;transform-origin:100% 50%;transform:rotateY(-90deg)}
    .t{top:0;transform-origin:50% 0;transform:rotateX(-90deg)}.b{bottom:0;transform-origin:50% 100%;transform:rotateX(90deg)}</style>
    <link rel="stylesheet" href="${FONTE}"><div class="t">${par(1)}</div><div class="b">${par(2)}</div><div class="e">${par(0)}</div><div class="d">${par(1)}</div>`, W, H, 1, `anel-${p.id}`);
  const arq = path.join(tmp, `anel-${p.id}.webp`);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", png, "-c:v", "libwebp", "-quality", "78", "-compression_level", "6", arq]);
  return fs.readFileSync(arq).toString("base64");
}));
const FRASE = ["Sistemas e apps feitos do zero,", "do desenho ao código."];
const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@88,560&text=${encodeURIComponent(FRASE.join(""))}`, { headers: { "User-Agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130.0 Safari/537.36" } })).text();
const letra = Buffer.from(await (await fetch(css.match(/url\((https:[^)]+)\)/)[1])).arrayBuffer()).toString("base64");

const N = P.length, PASSO = 3, CX = 400.8, CY = 262.9, LARG = 284;
const quadros = Array.from({ length: N * 4 + 1 }, (_, k) => `${+((k / (N * 4)) * 100).toFixed(4)}%{transform:scale(${+Math.pow(R, k / 4 - (N - 1)).toFixed(5)})}`).join("");
function banner(alt, sobe, tam, y) {
  const h = (LARG * H) / W;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 ${alt}" width="1280" height="${alt}" role="img" aria-label="sorry. ${FRASE.join(" ")}">
<style>
@font-face{font-family:A;src:url(data:font/woff2;base64,${letra}) format("woff2")}
.f{font:560 ${tam}px A,"Arial Narrow",Arial,sans-serif;letter-spacing:-.012em}
.a{animation:v ${N * PASSO}s linear infinite,s ${N * PASSO}s linear infinite}
@keyframes v{${quadros}}
@keyframes s{0%{opacity:0}${(50 / N).toFixed(2)}%,100%{opacity:1}}
@media(prefers-reduced-motion:reduce){.a{animation-play-state:paused}}
</style>
<defs><clipPath id="q"><rect width="1280" height="${alt}" rx="15"/></clipPath><clipPath id="o"><ellipse cx="${CX}" cy="${CY}" rx="146" ry="136"/></clipPath></defs>
<g clip-path="url(#q)"><rect width="1280" height="${alt}" fill="#9CC4FF"/>
<g transform="translate(0 ${-sobe})"><g clip-path="url(#o)"><rect x="250" y="120" width="300" height="290" fill="#0B1A54"/><g transform="translate(${CX} ${CY})">
${aneis.map((a, i) => `<g class="a" style="animation-delay:${-(((N - 1 - i) + 0.55) * PASSO).toFixed(2)}s"><image x="${-LARG / 2}" y="${-h / 2}" width="${LARG}" height="${h}" href="data:image/webp;base64,${a}"/></g>`).reverse().join("\n")}
</g></g><path fill="#0B1A54" d="${LETRAS}"/></g>
<g class="f" fill="#0B1A54">${FRASE.map((f, i) => `<text x="32" y="${y + i * tam * 1.12}">${f}</text>`).join("")}</g></g></svg>`;
}
fs.writeFileSync(path.join(saida, "banner.svg"), banner(492, 72, 38, 416));
fs.writeFileSync(path.join(saida, "banner-celular.svg"), banner(700, 68, 72, 572));
await b.close();
fs.rmSync(tmp, { recursive: true });
