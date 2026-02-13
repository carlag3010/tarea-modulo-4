const $ = id => document.getElementById(id);
let currentFilter = "all";

// calendario navegable
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth(); // 0-11

// =====================
function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.style.display = "block";
  setTimeout(() => t.style.display = "none", 2000);
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// Fecha local "YYYY-MM-DD"
function localISODate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toStartOfDay(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function todayStart() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function getCountdown(dateStr) {
  if (!dateStr) return "Sin contador";

  const now = new Date();
  const [y, m, d] = dateStr.split("-").map(Number);
  const due = new Date(y, m - 1, d, 23, 59, 59, 999);

  const diff = due - now;
  if (diff <= 0) return "Vencida";

  const sec = Math.floor(diff / 1000);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function formatDateOnly(dateStr) {
  if (!dateStr) return "Sin fecha";
  const d = toStartOfDay(dateStr);
  return d.toLocaleDateString("es-CL", { year: "numeric", month: "short", day: "2-digit" });
}

function priorityLabel(p) {
  if (p === "high") return "Alta";
  if (p === "med") return "Media";
  return "Baja";
}

function monthTitle(y, m) {
  const tmp = new Date(y, m, 1);
  return tmp.toLocaleDateString("es-CL", { month: "long", year: "numeric" })
    .replace(/^./, c => c.toUpperCase());
}



class Tarea {
  constructor({
    id,
    descripcion,
    nota = "",
    fechaLimite = "",
    prioridad = "med",
    estado = "pendiente",
    fechaCreacion = null,
    origen = "local"
  }) {
    this.id = id;
    this.descripcion = descripcion;
    this.nota = nota;
    this.fechaLimite = fechaLimite;
    this.prioridad = prioridad;
    this.estado = estado;

    this.fechaCreacion = fechaCreacion ?? localISODate();
    this.origen = origen;
  }

  toggle() {
    this.estado = this.estado === "pendiente" ? "completada" : "pendiente";
  }

  eliminar(gestor) {
    gestor.eliminar(this.id);
  }

  isOverdue() {
    const due = toStartOfDay(this.fechaLimite);
    if (!due) return false;
    return this.estado === "pendiente" && due < todayStart();
  }

  isDueToday() {
    if (!this.fechaLimite) return false;
    return this.estado === "pendiente" && this.fechaLimite === localISODate();
  }

  isUpcoming() {
    const due = toStartOfDay(this.fechaLimite);
    if (!due) return false;
    return this.estado === "pendiente" && due > todayStart(); // solo futuro
  }
}

class Gestor {
  constructor() {
    const data = JSON.parse(localStorage.getItem("tareas")) || [];
    this.tareas = data.map(t => new Tarea(t));
  }

  guardar() {
    localStorage.setItem("tareas", JSON.stringify(this.tareas));
  }

  agregar(data) {
    const tarea = new Tarea({ id: Date.now() + Math.floor(Math.random() * 1000), ...data });
    this.tareas.unshift(tarea);
    this.guardar();
  }

  eliminar(id) {
    this.tareas = this.tareas.filter(t => t.id !== id);
    this.guardar();
  }

  toggle(id) {
    const t = this.tareas.find(x => x.id === id);
    if (!t) return;
    t.toggle();
    this.guardar();
  }

  vaciar() {
    this.tareas = [];
    this.guardar();
  }

  borrarApi() {
    this.tareas = this.tareas.filter(t => t.origen !== "api");
    this.guardar();
  }
}

const gestor = new Gestor();

// =====================
// FILTROS + BUSCADOR
// =====================
function applyFilters(tasks) {
  let out = [...tasks];

  const q = $("searchInput").value.trim().toLowerCase();
  if (q) {
    out = out.filter(t =>
      t.descripcion.toLowerCase().includes(q) ||
      (t.nota || "").toLowerCase().includes(q)
    );
  }

  if (currentFilter === "dueToday") out = out.filter(t => t.isDueToday());
  if (currentFilter === "upcoming") out = out.filter(t => t.isUpcoming());
  if (currentFilter === "overdue") out = out.filter(t => t.isOverdue());
  if (["high", "med", "low"].includes(currentFilter)) out = out.filter(t => t.prioridad === currentFilter);

  return out;
}


function renderList() {
  const list = $("taskList");
  list.innerHTML = "";

  const total = gestor.tareas.length;
  const done = gestor.tareas.filter(t => t.estado === "completada").length;

  $("statTotal").textContent = `${total} total`;
  $("statPending").textContent = `${total - done} pendientes`;
  $("statDone").textContent = `${done} completadas`;

  const tasks = applyFilters(gestor.tareas);
  $("emptyState").style.display = tasks.length === 0 ? "block" : "none";

  tasks.forEach(t => {
    const li = document.createElement("li");

    const left = document.createElement("div");
    left.className = "left";

    const title = document.createElement("div");
    title.textContent = t.descripcion;
    if (t.estado === "completada") title.classList.add("completed");

    // mouseover
    title.addEventListener("mouseover", () => title.style.opacity = "0.75");
    title.addEventListener("mouseout", () => title.style.opacity = "1");

    // keyup (Enter completa)
    title.tabIndex = 0;
    title.addEventListener("keyup", e => {
      if (e.key === "Enter") {
        gestor.toggle(t.id);
        render();
      }
    });

    const meta = document.createElement("div");
    meta.className = "meta";

    const line1 = `Prioridad: ${priorityLabel(t.prioridad)} | Límite: ${formatDateOnly(t.fechaLimite)} | Cuenta: ${getCountdown(t.fechaLimite)}`;
    const line2 =
      `Creada: ${formatDateOnly(t.fechaCreacion)}` +
      (t.nota ? ` | Nota: ${t.nota}` : "") +
      (t.origen === "api" ? " | Origen: API" : "");

    meta.textContent = `${line1}\n${line2}`;

    left.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "actions";

    const btnToggle = document.createElement("button");
    btnToggle.className = "action-btn";
    btnToggle.textContent = t.estado === "pendiente" ? "✔" : "↩";
    btnToggle.title = t.estado === "pendiente" ? "Completar" : "Reabrir";
    btnToggle.onclick = () => { gestor.toggle(t.id); render(); };

    const btnDelete = document.createElement("button");
    btnDelete.className = "action-btn";
    btnDelete.textContent = "✖";
    btnDelete.title = "Eliminar";
    btnDelete.onclick = () => { t.eliminar(gestor); showToast("Tarea eliminada"); render(); };

    actions.append(btnToggle, btnDelete);

    li.append(left, actions);
    list.appendChild(li);
  });
}


function renderCalendar() {
  $("calTitle").textContent = monthTitle(calYear, calMonth);

  const calendar = $("calendar");
  calendar.innerHTML = "";

  const firstDay = new Date(calYear, calMonth, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7; // lunes=0
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  // días del mes anterior para completar la grilla
  const prevDays = new Date(calYear, calMonth, 0).getDate();

  const totalCells = 42; // 6 filas x 7

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement("div");
    cell.className = "day";

    let dayNumber;
    let cellYear = calYear;
    let cellMonth = calMonth;
    let inCurrentMonth = true;

    if (i < startWeekday) {
      // mes anterior
      inCurrentMonth = false;
      dayNumber = prevDays - (startWeekday - 1 - i);
      const prevDate = new Date(calYear, calMonth - 1, dayNumber);
      cellYear = prevDate.getFullYear();
      cellMonth = prevDate.getMonth();
      cell.classList.add("muted");
    } else if (i >= startWeekday + daysInMonth) {
      // mes siguiente
      inCurrentMonth = false;
      dayNumber = i - (startWeekday + daysInMonth) + 1;
      const nextDate = new Date(calYear, calMonth + 1, dayNumber);
      cellYear = nextDate.getFullYear();
      cellMonth = nextDate.getMonth();
      cell.classList.add("muted");
    } else {
      // mes actual
      dayNumber = i - startWeekday + 1;
    }

    const num = document.createElement("div");
    num.className = "day-number";
    num.textContent = dayNumber;
    cell.appendChild(num);

    const dateStr = `${cellYear}-${String(cellMonth + 1).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
    const tasksThatDay = gestor.tareas.filter(t => t.fechaLimite === dateStr);

    if (tasksThatDay.length > 0) {
      cell.classList.add("has-task");

      const top = tasksThatDay.slice(0, 2);
      top.forEach(t => {
        const pill = document.createElement("div");
        pill.className = "day-task";
        pill.textContent = `${t.descripcion} • ${priorityLabel(t.prioridad)}`;
        pill.title = `${t.descripcion} (${priorityLabel(t.prioridad)})`;

        pill.style.borderLeft = t.prioridad === "high"
          ? "4px solid rgba(232,65,24,0.9)"
          : t.prioridad === "med"
          ? "4px solid rgba(108,92,231,0.9)"
          : "4px solid rgba(0,168,255,0.9)";

        cell.appendChild(pill);
      });

      if (tasksThatDay.length > 2) {
        const more = document.createElement("div");
        more.className = "day-more";
        more.textContent = `+${tasksThatDay.length - 2} más`;
        cell.appendChild(more);
      }
    }

    calendar.appendChild(cell);
  }
}


function render() {
  renderList();
  renderCalendar();
}


$("searchInput").addEventListener("input", render);

document.querySelectorAll(".filters button").forEach(btn => {
  btn.addEventListener("click", () => {
    currentFilter = btn.dataset.filter;
    render();
  });
});

$("taskForm").addEventListener("submit", async e => {
  e.preventDefault();

  const desc = $("taskDesc").value.trim();
  const note = ($("taskNote").value || "").trim();
  const due = $("taskDue").value;
  const priority = $("taskPriority").value;

  showToast("Agregando...");
  await sleep(400);

  gestor.agregar({
    descripcion: desc,
    nota: note,
    fechaLimite: due,
    prioridad: priority,
    origen: "local"
  });

  $("taskForm").reset();
  showToast("Tarea agregada ✅");
  render();
});

$("btnClearAll").onclick = () => {
  if (!confirm("¿Eliminar todas?")) return;
  gestor.vaciar();
  showToast("Lista vaciada");
  render();
};

// Navegación calendario
$("btnPrevMonth").onclick = () => {
  const d = new Date(calYear, calMonth - 1, 1);
  calYear = d.getFullYear();
  calMonth = d.getMonth();
  renderCalendar();
};

$("btnNextMonth").onclick = () => {
  const d = new Date(calYear, calMonth + 1, 1);
  calYear = d.getFullYear();
  calMonth = d.getMonth();
  renderCalendar();
};

$("btnTodayMonth").onclick = () => {
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
  renderCalendar();
};


const apiTitlesES = [
  "Revisar correos pendientes",
  "Actualizar documento del proyecto",
  "Ordenar tareas por prioridad",
  "Preparar avance semanal",
  "Revisar fechas límite"
];

$("btnSyncApi").onclick = async () => {
  try {
    showToast("Sincronizando API...");
    gestor.borrarApi();

    const res = await fetch("https://jsonplaceholder.typicode.com/todos?_limit=5");
    if (!res.ok) throw new Error("API inválida");
    const data = await res.json();

    data.forEach((x, idx) => {
      const fallback = apiTitlesES[idx] || `Tarea importada #${x.id}`;
      const title = fallback;

      gestor.agregar({
        descripcion: `API: ${title}`,
        nota: "Importada desde API",
        prioridad: x.completed ? "low" : "med",
        fechaLimite: "",
        origen: "api"
      });

      if (x.completed) gestor.toggle(gestor.tareas[0].id);
    });

    showToast("API lista ✅");
    render();
  } catch (e) {
    console.error(e);
    showToast("Error API ❌");
  }
};

// contador en vivo
setInterval(renderList, 1000);
render();
