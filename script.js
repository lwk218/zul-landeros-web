/***********************
 * CONFIG
 ***********************/
const WHATSAPP_NUMBER = "5213412401891"; // 521 + tu número
const MENSAJE_WHATSAPP = "¡Hola! Me interesa adquirir un calzado que vi en su página";

const SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1OARVnUwWWGhXZjU3a3tnYiK8MdHfKX4S7uhiZMmkbBY/export?format=csv";

/***********************
 * DOM
 ***********************/
const catalogo = document.getElementById("catalogo");
const estado = document.getElementById("estado");
const buscar = document.getElementById("buscar");
const btnRecargar = document.getElementById("btn_recargar");

const fMarca = document.getElementById("f_marca");
const fTalla = document.getElementById("f_talla");
const btnLimpiar = document.getElementById("btn_limpiar");

document.getElementById("year").textContent = new Date().getFullYear();

let inventario = [];

/***********************
 * MARCAS (orden alfabético)
 ***********************/
const ALL_BRANDS = [
  "Adidas","Aldo","Alexander McQueen","ASICS","Balenciaga","BOSS","Brooks","Burberry",
  "Calvin Klein","Camper","Caterpillar","Champion","Clarks","Columbia","Converse",
  "Crocs","DC Shoes","Diadora","Diesel","Dolce & Gabbana","Dr. Martens","Ecco",
  "Ellesse","Fendi","Fila","GAP","Givenchy","Gucci","Guess","Helly Hansen",
  "Hoka","Jordan","Kappa","Keen","Kenzo","Lacoste","Lanvin","Le Coq Sportif",
  "Louis Vuitton","Lotto","Merrell","Mizuno","New Balance","Nike","Off-White",
  "On Running","Palladium","Prada","Puma","Quiksilver","Reebok","Reef","Rip Curl",
  "Salomon","Saucony","Skechers","Speedo","Steve Madden","Supra","The North Face",
  "Timberland","Tommy Hilfiger","UGG","Umbro","Under Armour","Vans","Veja",
  "Versace","Y-3","Yeezy","Zara"
].sort((a,b)=>a.localeCompare(b,"es"));

/***********************
 * HELPERS
 ***********************/
function waLink(){
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(MENSAJE_WHATSAPP)}`;
}

function normalizar(txt){
  return (txt ?? "")
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"")
    .trim();
}

/***********************
 * CSV PARSER
 ***********************/
function splitCSV(line){
  const out = [];
  let cur = "";
  let inQuotes = false;

  for(let i=0;i<line.length;i++){
    const ch = line[i];
    if(ch === '"'){
      if(inQuotes && line[i+1] === '"'){ cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if(ch === "," && !inQuotes){
      out.push(cur); cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function parseCSV(text){
  const lines = text.trim().split(/\r?\n/);
  const headers = splitCSV(lines[0]).map(h => h.trim());
  const rows = [];

  for(let i=1;i<lines.length;i++){
    if(!lines[i].trim()) continue;
    const vals = splitCSV(lines[i]);
    const obj = {};
    headers.forEach((h,idx)=> obj[h] = (vals[idx] ?? "").trim());
    rows.push(obj);
  }
  return rows;
}

/***********************
 * TALLAS
 ***********************/
function generarTallas(texto){
  if(!texto) return [];
  const clean = texto.replace(/\s/g,"").replace(/—/g,"-").replace(/–/g,"-");
  const partes = clean.split(",");

  const set = new Set();

  for(const p0 of partes){
    const p = p0.trim();
    if(!p) continue;

    if(p.includes("-")){
      const [aRaw,bRaw] = p.split("-");
      const a = Number(aRaw);
      const b = Number(bRaw);
      if(Number.isFinite(a) && Number.isFinite(b)){
        for(let t=a; t<=b+1e-9; t+=0.5){
          const v = Math.round(t*2)/2;
          set.add(v % 1 === 0 ? String(v.toFixed(0)) : String(v.toFixed(1)));
        }
      }
    } else {
      const n = Number(p);
      if(Number.isFinite(n)){
        const v = Math.round(n*2)/2;
        set.add(v % 1 === 0 ? String(v.toFixed(0)) : String(v.toFixed(1)));
      }
    }
  }

  return [...set].sort((x,y)=> Number(x) - Number(y));
}

/***********************
 * FOTOS Drive (thumbnail estable)
 ***********************/
function extraerDriveId(url){
  try{
    const u = new URL(url);
    if(!u.hostname.includes("drive.google.com")) return null;

    const m = u.pathname.match(/\/file\/d\/([^/]+)/);
    if(m && m[1]) return m[1];

    const id = u.searchParams.get("id");
    if(id) return id;
  }catch{}
  return null;
}

function toDirectImageUrl(url){
  const raw = (url ?? "").trim();
  if(!raw) return "";

  const id = extraerDriveId(raw);
  if(id){
    return `https://drive.google.com/thumbnail?id=${id}&sz=w1200`;
  }
  return raw;
}

function parseFotos(cell){
  if(!cell) return [];
  return cell
    .split("|")
    .map(s => s.trim())
    .filter(Boolean)
    .map(toDirectImageUrl);
}

/***********************
 * CARGAR INVENTARIO
 ***********************/
async function cargarInventario(){
  try{
    estado.textContent = "Cargando inventario…";

    const res = await fetch(SHEET_CSV_URL, { cache: "no-store" });
    if(!res.ok) throw new Error("No se pudo leer el CSV.");

    const csv = await res.text();
    const rows = parseCSV(csv);

    inventario = rows
      .filter(r => (r.activo ?? "").trim() === "1")
      .map(r => ({
        marca: (r.marca ?? "").trim(),
        modelo: (r.modelo ?? "").trim(),
        color: (r.color ?? "").trim(),
        tallas_texto: (r.tallas_texto ?? "").trim(),
        tallas_auto: generarTallas((r.tallas_texto ?? "").trim()),
        fotos: parseFotos((r.foto_url ?? "").trim()),
      }))
      .filter(x => x.modelo);

    // Orden alfabético por modelo
    inventario.sort((a,b)=>{
      const m = a.modelo.localeCompare(b.modelo,"es",{sensitivity:"base"});
      if(m !== 0) return m;
      return a.marca.localeCompare(b.marca,"es",{sensitivity:"base"});
    });

    cargarFiltros();
    render();
  }catch(err){
    console.error(err);
    inventario = [];
    catalogo.innerHTML = "";
    estado.textContent = "❌ Error: revisa permisos del Sheet (Cualquiera con enlace → Lector).";
  }
}

/***********************
 * FILTROS
 ***********************/
function cargarFiltros(){
  fMarca.innerHTML = ["Todas", ...ALL_BRANDS]
    .map(m => `<option value="${m}">${m}</option>`)
    .join("");

  const opts = ["Todas"];
  for(let t=12; t<=30; t+=0.5){
    const v = Math.round(t*2)/2;
    opts.push(v % 1 === 0 ? String(v.toFixed(0)) : String(v.toFixed(1)));
  }
  fTalla.innerHTML = opts.map(t => `<option value="${t}">${t}</option>`).join("");
}

function filtrar(){
  const q = normalizar(buscar.value);
  const marca = fMarca.value;
  const talla = fTalla.value;

  return inventario.filter(i=>{
    if(marca !== "Todas" && i.marca !== marca) return false;
    if(talla !== "Todas" && !i.tallas_auto.includes(talla)) return false;

    if(!q) return true;
    return normalizar(`${i.marca} ${i.modelo} ${i.color} ${i.tallas_texto}`).includes(q);
  });
}

/***********************
 * GALERÍA: puntitos + swipe + click
 ***********************/
function buildDots(count){
  const dots = document.createElement("div");
  dots.className = "dots";
  for(let i=0;i<count;i++){
    const d = document.createElement("div");
    d.className = "dot" + (i===0 ? " active" : "");
    dots.appendChild(d);
  }
  return dots;
}

function setActiveDot(dotsEl, idx){
  if(!dotsEl) return;
  const all = dotsEl.querySelectorAll(".dot");
  all.forEach((d,i)=> d.classList.toggle("active", i===idx));
}

function showImage(imgEl, dotsEl, fotos, idx){
  if(!imgEl || !Array.isArray(fotos) || fotos.length===0) return;
  const safeIdx = ((idx % fotos.length) + fotos.length) % fotos.length;
  imgEl.dataset.i = String(safeIdx);
  imgEl.src = fotos[safeIdx];
  setActiveDot(dotsEl, safeIdx);
}

function attachSwipe(thumbEl, imgEl, dotsEl, fotos){
  let startX = 0;
  let startY = 0;
  let tracking = false;

  const threshold = 30;      // px mínimo para considerar swipe
  const maxVertical = 50;    // si se mueve mucho vertical, dejamos scroll

  thumbEl.addEventListener("touchstart", (e)=>{
    if(!e.touches || e.touches.length !== 1) return;
    tracking = true;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  thumbEl.addEventListener("touchmove", (e)=>{
    if(!tracking || !e.touches || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;

    // si está scrolleando vertical, no interferimos
    if(Math.abs(dy) > maxVertical) tracking = false;

    // si detectamos swipe horizontal claro, prevenimos “clicks raros”
    if(Math.abs(dx) > threshold && Math.abs(dy) < maxVertical){
      // no hacemos preventDefault para no romper en algunos android,
      // el cambio se hace en touchend
    }
  }, { passive: true });

  thumbEl.addEventListener("touchend", (e)=>{
    if(!tracking) return;
    tracking = false;

    // usamos changedTouches para obtener fin
    const t = e.changedTouches && e.changedTouches[0];
    if(!t) return;

    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    if(Math.abs(dx) < threshold) return;           // no fue swipe
    if(Math.abs(dy) > maxVertical) return;         // fue scroll

    const cur = Number(imgEl.dataset.i || "0");
    const next = dx < 0 ? cur + 1 : cur - 1;       // izquierda = siguiente
    showImage(imgEl, dotsEl, fotos, next);
  }, { passive: true });
}

/***********************
 * RENDER
 ***********************/
function render(){
  const lista = filtrar();
  catalogo.innerHTML = "";
  estado.textContent = `Mostrando ${lista.length} tenis.`;

  if(!lista.length){
    const empty = document.createElement("div");
    empty.style.gridColumn = "1 / -1";
    empty.style.color = "#666";
    empty.textContent = "No hay modelos que coincidan con tus filtros.";
    catalogo.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();

  for(const item of lista){
    const card = document.createElement("div");
    card.className = "card";

    const thumb = document.createElement("div");
    thumb.className = "thumb";

    if(item.fotos.length > 0){
      const img = document.createElement("img");
      img.alt = item.modelo || "Tenis";
      img.dataset.i = "0";

      const dots = item.fotos.length > 1 ? buildDots(item.fotos.length) : null;

      // cargar primera
      showImage(img, dots, item.fotos, 0);

      // fallback si falla la imagen
      img.addEventListener("error", ()=>{
        thumb.innerHTML = "";
        const fb = document.createElement("div");
        fb.className = "fallback";
        fb.textContent = "👟";
        thumb.appendChild(fb);
      });

      // click en PC = siguiente
      img.addEventListener("click", ()=>{
        if(item.fotos.length <= 1) return;
        const cur = Number(img.dataset.i || "0");
        showImage(img, dots, item.fotos, cur + 1);
      });

      thumb.appendChild(img);
      if(dots) thumb.appendChild(dots);

      // swipe en móvil
      if(item.fotos.length > 1){
        attachSwipe(thumb, img, dots, item.fotos);
      }
    } else {
      const fb = document.createElement("div");
      fb.className = "fallback";
      fb.textContent = "👟";
      thumb.appendChild(fb);
    }

    const title = document.createElement("h3");
    title.className = "model";
    title.textContent = item.modelo;

    const pills = document.createElement("div");
    pills.className = "pills";

    const pMarca = document.createElement("span");
    pMarca.className = "pill";
    pMarca.textContent = item.marca || "—";

    const pColor = document.createElement("span");
    pColor.className = "pill";
    pColor.textContent = item.color || "—";

    pills.appendChild(pMarca);
    pills.appendChild(pColor);

    const tallas = document.createElement("p");
    tallas.className = "tallas";
    tallas.innerHTML = `<strong>Tallas:</strong> ${item.tallas_texto || "—"}`;

    const wa = document.createElement("a");
    wa.className = "wa";
    wa.target = "_blank";
    wa.href = waLink();
    wa.textContent = "Pedir por WhatsApp";

    card.appendChild(thumb);
    card.appendChild(title);
    card.appendChild(pills);
    card.appendChild(tallas);
    card.appendChild(wa);

    frag.appendChild(card);
  }

  catalogo.appendChild(frag);
}

/***********************
 * EVENTOS
 ***********************/
buscar.addEventListener("input", render);
btnRecargar.addEventListener("click", cargarInventario);
[fMarca, fTalla].forEach(el => el.addEventListener("change", render));
btnLimpiar.addEventListener("click", ()=>{
  buscar.value = "";
  fMarca.value = "Todas";
  fTalla.value = "Todas";
  render();
});

/***********************
 * START
 ***********************/
cargarInventario();