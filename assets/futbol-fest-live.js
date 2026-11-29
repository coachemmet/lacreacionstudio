(() => {
  const query = new URLSearchParams(location.search);
  const demo = query.get("demo") === "1";
  const view = query.get("vista") || "panel";
  const config = window.futbolFestConfig || {};
  const configured = Boolean(config.url && config.key);
  const storage = "futbol-fest-ensayo-v1";
  const authStorage = "futbol-fest-auth-v1";
  const formations = {
    "1-2-1": [[50,87],[50,68],[23,49],[77,49],[50,23]],
    "2-2": [[50,87],[26,66],[74,66],[26,30],[74,30]],
    "3-1": [[50,87],[23,58],[50,64],[77,58],[50,24]]
  };
  const initial = { teams: [], matches: [], live: "", match: "", side: 0 };
  let record = {revision: 0, state: initial};
  let session = null;
  let saving = false;
  let refreshing = false;
  let lastError = "";
  let app;
  let status;
  const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);
  const https = value => {
    try { const url = new URL(value); return url.protocol === "https:" ? url.href : ""; }
    catch { return ""; }
  };
  const teamImage = t => https(t?.badge) ? '<img alt="" src="' + escape(https(t.badge)) + '">' : "";
  const team = id => record.state.teams.find(t => t.id === id);
  const name = id => escape(team(id)?.name || "Equipo");
  const active = () => record.state.matches.find(m => m.id === record.state.match);
  const demoSuffix = demo ? "&demo=1" : "";
  const appUrl = "futbol-fest-produccion.html";
  const isOperator = () => demo || session?.user?.app_metadata?.futbol_fest_operator === true;

  async function request(path, options = {}) {
    const response = await fetch(config.url.replace(/\/$/, "") + path, {
      cache: "no-store",
      method: options.method || "GET",
      headers: {
        apikey: config.key,
        ...(options.body ? {"Content-Type": "application/json"} : {}),
        ...(options.token ? {Authorization: "Bearer " + options.token} : {}),
        ...(options.method === "PATCH" ? {Prefer: "return=representation"} : {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.msg || data.message || "Error de conexión");
    return data;
  }

  async function token() {
    if (!session) throw Error("Inicia sesión.");
    if (session.expires_at * 1000 > Date.now() + 60000) return session.access_token;
    session = await request("/auth/v1/token?grant_type=refresh_token", {
      method:"POST", body:{refresh_token:session.refresh_token}
    });
    sessionStorage.setItem(authStorage, JSON.stringify(session));
    return session.access_token;
  }

  async function read() {
    if (demo) return JSON.parse(localStorage.getItem(storage) || "null") || {revision:0,state:initial};
    const operator = app && view === "panel" && isOperator();
    const rows = operator
      ? await request("/rest/v1/futbol_fest?id=eq.1&select=revision,state",{token:await token()})
      : await request("/rest/v1/rpc/read_futbol_fest");
    if (!rows.length) throw Error("Falta inicializar la base de datos del torneo.");
    return rows[0];
  }

  function notify(message) {
    if (status) status.textContent = message;
  }

  async function refresh() {
    if ((!demo && !configured) || saving || refreshing) return;
    refreshing = true;
    try {
      const next = await read();
      const changed = next.revision !== record.revision || next.state !== record.state || lastError;
      if (!saving && next.revision >= record.revision) record = next;
      if (lastError) notify("");
      lastError = "";
      if (changed && !saving) render();
    } catch (error) {
      if (!lastError) notify("No se pudo cargar el estado. Se reintentará automáticamente.");
      lastError = error.message;
      renderPublic();
    } finally { refreshing = false; }
  }

  async function save(change, trigger) {
    if (saving) return false;
    saving = true;
    if (trigger) trigger.disabled = true;
    try {
      const next = structuredClone(record.state);
      change(next);
      const update = {revision:record.revision + 1,state:next};
      if (demo) {
        if ((await read()).revision !== record.revision) throw Error("Hay cambios recientes. Vuelve a intentar.");
        localStorage.setItem(storage, JSON.stringify(update));
      } else {
        const rows = await request("/rest/v1/futbol_fest?id=eq.1&revision=eq." + record.revision, {
          method:"PATCH", token:await token(), body:update
        });
        if (!rows.length) throw Error("El estado cambió o tu cuenta no tiene acceso. Revisa los datos antes de guardar.");
      }
      record = update;
      notify("Cambios guardados.");
      render();
      return true;
    } catch (error) {
      notify(error.message);
      return false;
    } finally {
      saving = false;
      if (trigger) trigger.disabled = false;
    }
  }

  function standings(state) {
    const rows = new Map(state.teams.map(t => [t.id, {name:t.name,j:0,g:0,e:0,p:0,gf:0,gc:0,pts:0}]));
    for (const m of state.matches.filter(m => m.final)) {
      const home = rows.get(m.teams[0]), away = rows.get(m.teams[1]);
      if (!home || !away) continue;
      const [a,b] = m.score;
      for (const [row,forGoals,against] of [[home,a,b],[away,b,a]]) {
        row.j++;
        row.gf += forGoals;
        row.gc += against;
        if (forGoals > against) { row.g++; row.pts += 3; }
        if (forGoals === against) { row.e++; row.pts++; }
        if (forGoals < against) row.p++;
      }
    }
    return [...rows.values()].sort((a,b) => b.pts-a.pts || (b.gf-b.gc)-(a.gf-a.gc) || b.gf-a.gf || a.name.localeCompare(b.name,"es"));
  }
  function table() {
    const rows = standings(record.state);
    if (!rows.length) return "<p>Aún no hay equipos publicados.</p>";
    return '<div class="fest-table"><table><thead><tr><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th></tr></thead><tbody>' +
      rows.map(r => '<tr><th scope="row">'+escape(r.name)+'</th>'+[r.j,r.g,r.e,r.p,r.gf,r.gc,r.gf-r.gc,r.pts].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("") +
      '</tbody></table></div>';
  }
  function live() {
    const url = https(record.state.live);
    return url ? '<a class="fest-live" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">● EN VIVO · La Creación Studio</a>' : "";
  }
  function score(m) {
    if (!m) return "";
    return '<div class="fest-score">' + teamImage(team(m.teams[0])) + name(m.teams[0]) + ' <strong>' + m.score.join(" – ") + '</strong> ' +
      name(m.teams[1]) + teamImage(team(m.teams[1])) + '</div>' + (m.final ? '<div style="text-align:center">Final</div>' : "");
  }
  function goalsFor(match, side) {
    return (match.goals || []).filter(goal => goal.side === side);
  }
  function scorers(match) {
    const lines = match.teams.map((id, side) => {
      const goals = goalsFor(match, side);
      return goals.length ? '<li>'+name(id)+' · '+goals.map(g=>escape(g.name)).join(", ")+'</li>' : "";
    }).join("");
    return lines ? '<ul class="fest-scorers">'+lines+'</ul>' : "";
  }
  function results() {
    const games = record.state.matches.filter(m=>m.final);
    return games.length ? '<ul>'+games.slice().reverse().map(m=>'<li>'+name(m.teams[0])+' <strong>'+m.score.join(" – ")+'</strong> '+name(m.teams[1])+' <small>'+escape(m.schedule)+'</small>'+scorers(m)+'</li>').join("")+'</ul>'
      : "<p>Aún no hay resultados finales.</p>";
  }
  function pitch(positions, players, editable) {
    return '<div class="fest-pitch" aria-label="Cancha de fútbol 5">'+positions.map(([x,y],i) => {
      const player = players[i];
      const label = i === 0 ? "Arquero" : "Jugador " + i;
      const tag = editable ? "button" : "div";
      const photo = https(player?.photo);
      const portrait = photo ? '<img class="fest-portrait" alt="" draggable="false" src="'+escape(photo)+'">' : "";
      return '<'+tag+(editable?' type="button"':'')+' class="fest-player" data-position="'+i+'" aria-label="'+label+'" style="left:'+x+'%;top:'+y+'%">'+portrait+'<b>'+escape(player?.number || label)+'</b><span>'+escape(player?.name || "")+'</span></'+tag+'>';
    }).join("")+'</div>';
  }
  function lineup(side) {
    const m = active();
    const published = m?.lineups?.[side];
    const t = team(m?.teams[side]);
    if (!published || !t) return "";
    return lineupHeading(t, published.formation)+
      pitch(published.positions,published.players || published.ids.map(id=>t.players?.find(p=>p.id===id)),false);
  }
  function lineupHeading(team, formation) {
    return '<h1 class="fest-heading">'+teamImage(team)+escape(team.name)+' · '+escape(formation)+'</h1>';
  }
  const outputs = [
    ["marcador","Marcador"],["alineacion","Alineación al aire"],
    ["alineacion&equipo=0","Alineación local"],["alineacion&equipo=1","Alineación visitante"],
    ["tabla","Clasificación"],["resultados","Resultados"]
  ];
  function graphic(type, side) {
    if (type === "marcador") return score(active());
    if (type === "alineacion") return lineup(side);
    if (type === "tabla") return "<h1>Clasificación · Fútbol Fest</h1>"+table();
    if (type === "resultados") return "<h1>Resultados · Fútbol Fest</h1>"+results();
    return "";
  }
  function fill(node, html) {
    if (node._festHtml !== html) {
      node._festHtml = html;
      node.innerHTML = html;
    }
  }
  function renderPublic() {
    document.querySelectorAll('[data-fest="live"]').forEach(node => {
      fill(node, live());
      node.hidden = !node._festHtml;
    });
    document.querySelectorAll('[data-fest="public"]').forEach(node => {
      const note = demo ? '<p><strong>Modo ensayo</strong></p>' : "";
      fill(node, '<h2>Resultados del Fútbol Fest</h2>'+note+live()+
        ((!demo&&!configured) ? '<p>Los resultados se publicarán aquí durante el torneo.</p>' :
          (lastError ? '<p>Actualización temporalmente interrumpida.</p>' : "")+'<h3>Clasificación</h3>'+table()+'<h3>Resultados finales</h3>'+results()));
    });
    if (!app || view === "panel") return;
    const content = graphic(view, query.has("equipo") ? Number(query.get("equipo")) : record.state.side);
    fill(app, content ? '<section class="fest-panel">'+content+'</section>' : "");
  }

  function options(items, label, value) {
    return '<option value="">Seleccionar</option>'+items.map(item=>'<option value="'+escape(item.id)+'"'+(item.id===value?' selected':'')+'>'+label(item)+'</option>').join("");
  }
  const field = (label, html) => '<label>'+label+html+'</label>';
  const button = label => '<button>'+label+'</button>';
  let selectedMatch = "";
  function renderPanel() {
    if (!app || view !== "panel" || !isOperator()) return;
    const teams = record.state.teams;
    fill(document.getElementById("fest-teams"), options(teams,t=>escape(t.name),document.getElementById("fest-teams").value));
    for (const select of document.querySelectorAll("#fest-match-form select")) {
      fill(select,options(teams,t=>escape(t.name),select.value));
    }
    const select = document.getElementById("fest-matches");
    fill(select,options(record.state.matches,m=>m.teams.map(name).join(" vs. ")+" · "+escape(m.schedule),selectedMatch));
    const selected = record.state.matches.find(m=>m.id===selectedMatch);
    document.getElementById("fest-match-controls").hidden = !selected;
    fill(document.getElementById("fest-onair"),active() ? active().teams.map(name).join(" vs. ") : "Sin partido al aire");
    fill(document.getElementById("fest-live-status"),record.state.live ? "Widget en vivo activo" : "Widget en vivo apagado");
    document.getElementById("fest-output").onchange();
    document.getElementById("fest-image-team").onchange();
    if (selected) document.getElementById("fest-goal-side").onchange();
  }
  function render() { renderPublic(); renderPanel(); }

  function setupOperator() {
    app.innerHTML = '<h1>Producción · Fútbol Fest</h1><p id="fest-status" role="status"></p>'+
      (demo ? '<p>Ensayo en este navegador. Abre las vistas en pestañas del mismo perfil.</p>' : '<button id="fest-signout">Cerrar sesión</button>')+
      '<section class="fest-panel"><h2>Equipos y plantillas</h2>'+
      '<form id="fest-team">'+field("Equipo",'<input name="name" required maxlength="64">')+
      field("URL HTTPS del escudo",'<input name="badge" type="url">')+button("Agregar equipo")+'</form>'+
      '<form id="fest-player">'+field("Equipo",'<select id="fest-teams" name="team" required></select>')+
      field("Nombre de transmisión",'<input name="name" required maxlength="48">')+field("Dorsal",'<input name="number" type="number" min="0" max="99" required>')+button("Agregar jugador")+'</form>'+
      '<form id="fest-image">'+field("Equipo",'<select id="fest-image-team" name="team" required></select>')+
      field("Imagen de",'<select id="fest-image-player" name="player"></select>')+
      field("Enlace HTTPS de la imagen",'<input name="image" type="url" placeholder="Vacío para quitar la imagen">')+
      button("Guardar imagen")+'</form></section>'+
      '<section class="fest-panel"><h2>Partidos y resultados</h2>'+
      '<form id="fest-match-form">'+field("Local",'<select name="home" required></select>')+field("Visitante",'<select name="away" required></select>')+
      field("Horario y cancha",'<input name="schedule" required maxlength="100" placeholder="17 dic · 4:00 p. m. · Cancha 1">')+button("Crear partido")+'</form>'+
      field("Partido a operar",'<select id="fest-matches"></select>')+
      '<div id="fest-match-controls" hidden><p id="fest-onair"></p><button id="fest-onair-button">Poner partido al aire</button>'+
      '<form id="fest-score">'+field("Goles local",'<input name="home" type="number" min="0" max="99" required>')+
      field("Goles visitante",'<input name="away" type="number" min="0" max="99" required>')+
      '<button value="live">Guardar marcador</button><button value="final">Confirmar resultado final</button></form>'+
      '<h3>Goleadores del partido</h3><form id="fest-goal">'+
      field("Equipo del goleador",'<select id="fest-goal-side" name="side"></select>')+
      field("Jugador",'<select id="fest-goal-player" name="player" required></select>')+
      '<button value="assign">Asignar a un gol del marcador</button><button value="add">Sumar gol al marcador</button></form>'+
      '<div id="fest-goals"></div><h3>Preparar alineación</h3><form id="fest-lineup">'+field("Alineación",'<select name="side"><option value="0">Local</option><option value="1">Visitante</option></select>')+
      field("Formación",'<select name="formation">'+Object.keys(formations).map(f=>'<option>'+f+'</option>').join("")+'</select>')+
      '<div id="fest-lineup-players" class="fest-actions"></div><button>Publicar alineación</button></form><div id="fest-preview"></div></div></section>'+
      '<section class="fest-panel"><h2>Transmisión</h2><p id="fest-live-status"></p><form id="fest-live">'+
      field("URL HTTPS de la transmisión",'<input name="url" type="url" required>')+'<button>Activar EN VIVO</button></form><button id="fest-offline">Desactivar EN VIVO</button></section>'+
      '<section class="fest-panel"><h2>Vista previa de OBS</h2><div class="fest-actions">'+
      field("Gráfico",'<select id="fest-output">'+outputs.map(([url,label])=>'<option value="'+url+'">'+label+'</option>').join("")+'</select>')+
      '<button id="fest-copy-output" type="button">Copiar enlace para OBS</button>'+
      '<a id="fest-open-output" target="_blank" rel="noopener">Abrir gráfico</a></div>'+
      '<div id="fest-output-preview" class="fest-output-preview"></div>'+
      '<a target="_blank" rel="noopener" href="futbol-fest.html'+(demo?'?demo=1':'')+'#resultados-futbol-fest">Página de resultados</a></section>';
    status = document.getElementById("fest-status");
    const element = id => document.getElementById(id);
    const outputSelect = element("fest-output");
    const outputLink = element("fest-open-output");
    outputSelect.onchange = () => {
      const [type, sideOption] = outputSelect.value.split("&equipo=");
      const side = sideOption === undefined ? record.state.side : Number(sideOption);
      outputLink.href = appUrl+"?vista="+outputSelect.value+demoSuffix;
      const empty = type === "marcador" ? "Pon un partido al aire para ver su marcador." : "Publica la alineación de este equipo para ver el parado táctico.";
      fill(element("fest-output-preview"),graphic(type,side) || '<p>'+empty+'</p>');
    };
    element("fest-copy-output").onclick = async () => {
      try {
        await navigator.clipboard.writeText(outputLink.href);
        notify("Enlace para OBS copiado.");
        element("fest-copy-output").textContent = "Enlace copiado";
      } catch { notify("Abre el gráfico y copia la dirección de la pestaña."); }
    };
    outputSelect.addEventListener("change",()=>{element("fest-copy-output").textContent="Copiar enlace para OBS";});
    const imageTeam = element("fest-image-team");
    const imagePlayer = element("fest-image-player");
    function loadImageValue() {
      const selectedTeam = team(imageTeam.value);
      const selectedPlayer = selectedTeam?.players.find(p=>p.id===imagePlayer.value);
      element("fest-image").elements.image.value = selectedPlayer ? selectedPlayer.photo || "" : selectedTeam?.badge || "";
    }
    imageTeam.onchange = () => {
      fill(imageTeam,options(record.state.teams,t=>escape(t.name),imageTeam.value));
      const roster = team(imageTeam.value)?.players || [];
      fill(imagePlayer,'<option value="">Escudo del equipo</option>'+options(roster,p=>escape(p.number+" · "+p.name),imagePlayer.value).replace('<option value="">Seleccionar</option>',""));
    };
    imageTeam.addEventListener("change",()=>{imagePlayer.value="";loadImageValue();});
    imagePlayer.addEventListener("change",loadImageValue);
    if (!demo) element("fest-signout").onclick = async () => {
      try { await request("/auth/v1/logout", {method:"POST",token:await token()}); }
      catch { /* Clear the local session even if the network is down. */ }
      sessionStorage.removeItem(authStorage);
      location.reload();
    };
    function submit(id, callback) {
      element(id).onsubmit = async event => {
        event.preventDefault();
        await callback(Object.fromEntries(new FormData(event.target)),event);
      };
    }
    submit("fest-team", async ({name,badge},e) => {
      if (await save(state=>{
        if (!name.trim() || (badge && !https(badge))) throw Error("Ingresa un equipo y, si incluyes un escudo, usa una URL HTTPS.");
        if (state.teams.some(t=>t.name.toLowerCase()===name.trim().toLowerCase())) throw Error("Ese equipo ya existe.");
        state.teams.push({id:crypto.randomUUID(),name:name.trim(),badge,players:[]});
      },e.submitter)) e.target.reset();
    });
    submit("fest-player", async ({team,name,number},e) => {
      if (await save(state=>{
        const t = state.teams.find(t=>t.id===team);
        if (!t || !name.trim()) throw Error("Selecciona equipo y escribe el nombre.");
        if (t.players.some(p=>Number(p.number)===Number(number))) throw Error("El dorsal ya está registrado en ese equipo.");
        t.players.push({id:crypto.randomUUID(),name:name.trim(),number:String(Number(number))});
      },e.submitter)) { e.target.elements.name.value = ""; e.target.elements.number.value = ""; }
    });
    submit("fest-image", ({team:teamId,player:playerId,image},e) => save(state=>{
      const t = state.teams.find(t=>t.id===teamId);
      if (!t || (image && !https(image))) throw Error("Elige el equipo y usa un enlace HTTPS directo a la imagen.");
      const url = image ? https(image) : "";
      if (!playerId) { t.badge=url; return; }
      const p = t.players.find(p=>p.id===playerId);
      if (!p) throw Error("Elige un jugador de este equipo.");
      p.photo=url;
      for (const m of state.matches) {
        const side = m.teams.indexOf(t.id);
        const lineup = m.lineups?.[side];
        const index = lineup?.ids.indexOf(p.id) ?? -1;
        if (index >= 0 && lineup.players?.[index]) lineup.players[index].photo=url;
      }
    },e.submitter));
    submit("fest-match-form", async ({home,away,schedule},e) => {
      if (await save(state=>{
        if (home===away || !schedule.trim()) throw Error("Elige dos equipos distintos e indica horario y cancha.");
        state.matches.push({id:crypto.randomUUID(),teams:[home,away],schedule:schedule.trim(),score:[0,0],final:false,lineups:[null,null]});
      },e.submitter)) e.target.reset();
    });
    const getSelected = () => record.state.matches.find(m=>m.id===selectedMatch);
    const goalSide = element("fest-goal-side");
    const goalPlayer = element("fest-goal-player");
    goalSide.onchange = () => {
      const m = getSelected();
      if (!m) return;
      fill(goalSide,m.teams.map((id,i)=>'<option value="'+i+'"'+(String(i)===goalSide.value?' selected':'')+'>'+name(id)+'</option>').join(""));
      const roster = team(m.teams[Number(goalSide.value)])?.players || [];
      fill(goalPlayer,options(roster,p=>escape(p.number+" · "+p.name),goalPlayer.value));
      const goals = m.goals || [];
      fill(element("fest-goals"),goals.length ? '<ul>'+goals.map(goal=>'<li>'+name(m.teams[goal.side])+' · '+escape(goal.name)+
        ' <button type="button" data-remove-goal="'+escape(goal.id)+'">Quitar atribución</button></li>').join("")+'</ul>' : "<p>Aún no hay goleadores anotados.</p>");
    };
    element("fest-goals").onclick = e => {
      const id = e.target.dataset.removeGoal;
      if (id) save(state=>{
        const m = state.matches.find(m=>m.id===selectedMatch);
        m.goals = m.goals.filter(goal=>goal.id!==id);
      },e.target);
    };
    submit("fest-goal",async ({side,player},e)=>{
      const index = Number(side);
      const add = e.submitter.value==="add";
      const matchId = selectedMatch;
      if (await save(state=>{
        const m = state.matches.find(m=>m.id===selectedMatch);
        const p = state.teams.find(t=>t.id===m.teams[index])?.players.find(p=>p.id===player);
        if (!p) throw Error("Elige un jugador del equipo.");
        if (add && (m.final || m.score[index]>=99)) throw Error("Para corregir un resultado final o revisar el marcador, usa los campos de goles.");
        if (!add && goalsFor(m,index).length>=m.score[index]) throw Error("Este equipo no tiene goles sin asignar.");
        if (add) m.score[index]++;
        m.goals ||= [];
        m.goals.push({id:crypto.randomUUID(),side:index,name:p.name});
      },e.submitter) && add && selectedMatch===matchId) {
        const inputs = element("fest-score").elements;
        inputs.home.value = getSelected().score[0];
        inputs.away.value = getSelected().score[1];
      }
    });
    element("fest-onair-button").onclick = e => save(state=>{state.match=selectedMatch;},e.target);
    submit("fest-score", ({home,away},e) => save(state=>{
      const m = state.matches.find(m=>m.id===selectedMatch);
      if (m.final && e.submitter.value !== "final") throw Error("Para corregir un partido finalizado, confirma el resultado final corregido.");
      const scores = [Number(home),Number(away)];
      if (scores.some((count,side)=>count<goalsFor(m,side).length)) throw Error("Quita las atribuciones de gol necesarias antes de bajar ese marcador.");
      m.score=scores;
      m.final=e.submitter.value==="final";
    },e.submitter));
    submit("fest-live", ({url},e) => save(state=>{
      if (!https(url)) throw Error("Usa una URL HTTPS de la transmisión.");
      state.live=https(url);
    },e.submitter));
    element("fest-offline").onclick = e => save(state=>{state.live="";},e.target);

    const form = element("fest-lineup");
    let positions = [];
    const side = () => Number(form.elements.side.value);
    const players = () => team(getSelected()?.teams[side()])?.players || [];
    const selectors = () => [...form.querySelectorAll("[data-player-select]")];
    function preview() {
      const roster = players();
      const panel = element("fest-preview");
      const t = team(getSelected().teams[side()]);
      panel.innerHTML = lineupHeading(t,form.elements.formation.value)+pitch(positions,selectors().map(s=>roster.find(p=>p.id===s.value)),true);
      for (const marker of panel.querySelectorAll("[data-position]")) {
        const i = Number(marker.dataset.position);
        marker.onpointerdown = e => marker.setPointerCapture(e.pointerId);
        marker.onpointermove = e => {
          if (!marker.hasPointerCapture(e.pointerId)) return;
          const r = marker.parentElement.getBoundingClientRect();
          move(i,(e.clientX-r.left)*100/r.width,(e.clientY-r.top)*100/r.height);
        };
        marker.onkeydown = e => {
          const delta = {ArrowUp:[0,-2],ArrowDown:[0,2],ArrowLeft:[-2,0],ArrowRight:[2,0]}[e.key];
          if (!delta) return;
          e.preventDefault();
          move(i,positions[i][0]+delta[0],positions[i][1]+delta[1]);
        };
        function move(index,x,y) {
          const clamp = n => Math.min(87,Math.max(13,n));
          positions[index] = [clamp(x),Math.min(90,Math.max(10,y))];
          marker.style.left=positions[index][0]+"%";
          marker.style.top=positions[index][1]+"%";
        }
      }
    }
    function loadLineup() {
      const saved = getSelected()?.lineups?.[side()];
      form.elements.formation.value = saved?.formation || "1-2-1";
      positions = structuredClone(saved?.positions || formations[form.elements.formation.value]);
      element("fest-lineup-players").innerHTML = positions.map((_,i)=>
        field(i===0?"Arquero":"Jugador "+i,'<select data-player-select required>'+options(players(),p=>escape(p.number+" · "+p.name),saved?.ids[i])+'</select>')).join("");
      selectors().forEach(select=>{select.onchange=preview;});
      preview();
    }
    form.elements.side.onchange=loadLineup;
    form.elements.formation.onchange=()=>{
      positions=structuredClone(formations[form.elements.formation.value]);
      preview();
    };
    element("fest-matches").onchange=e=>{
      selectedMatch=e.target.value;
      const m=getSelected();
      renderPanel();
      if (!m) return;
      element("fest-score").elements.home.value=m.score[0];
      element("fest-score").elements.away.value=m.score[1];
      form.elements.side.value="0";
      loadLineup();
    };
    submit("fest-lineup", ({formation},e) => save(state=>{
      const ids=selectors().map(s=>s.value);
      if (ids.length!==5 || ids.some(id=>!id) || new Set(ids).size!==5) throw Error("Selecciona cinco jugadores distintos.");
      const m=state.matches.find(m=>m.id===selectedMatch);
      const roster = state.teams.find(t=>t.id===m.teams[side()]).players;
      const starters = ids.map(id=>roster.find(p=>p.id===id));
      if (starters.some(p=>!p)) throw Error("Selección desactualizada. Vuelve a elegir a los jugadores.");
      m.lineups[side()]={formation,ids,players:starters.map(({name,number,photo})=>({name,number,photo:photo || ""})),positions:structuredClone(positions)};
      state.match=m.id;
      state.side=side();
    },e.submitter));
    render();
  }

  function designPreview(root) {
    const fixture = JSON.parse(document.getElementById("fest-design-fixture").textContent);
    record = {revision:0,state:fixture};
    const selection = document.getElementById("fest-design-view");
    const link = document.getElementById("fest-design-output");
    const teamBlock = id => {
      const t = team(id);
      return '<span class="ff-side"><span class="ff-crest" aria-hidden="true">'+escape(t.name.split(" ").map(word=>word[0]).slice(0,2).join(""))+'</span><b>'+name(id)+'</b></span>';
    };
    const scoreRow = m => '<div class="ff-match-row">'+teamBlock(m.teams[0])+'<strong>'+m.score.join(" – ")+'</strong>'+teamBlock(m.teams[1])+'</div>';
    const matchCards = () => '<div class="ff-results">'+fixture.matches.filter(m=>m.final).map(m=>
      '<article><div class="ff-match-meta"><span>'+escape(m.schedule)+'</span><b>Final</b></div>'+scoreRow(m)+scorers(m)+'</article>'
    ).join("")+'</div>';
    function viewMarkup(type) {
      if (type === "marcador") return '<article class="ff-scorecard"><div class="ff-match-meta"><b>Fútbol Fest</b><span>Final</span></div>'+scoreRow(active())+'</article>';
      if (type === "alineacion") return '<article class="ff-lineup"><div class="ff-match-meta"><b>Fútbol Fest</b><span>Alineación titular · 5 contra 5</span></div>'+lineup(0)+'</article>';
      if (type === "tabla") return '<section class="ff-card"><h2>Clasificación</h2>'+table()+'</section>';
      if (type === "resultados") return '<section class="ff-card"><h2>Resultados finales</h2>'+matchCards()+'</section>';
      return '<div class="ff-board"><section class="ff-card"><h2>Resultados finales</h2>'+matchCards()+'</section>'+
        '<section class="ff-card"><h2>Clasificación</h2>'+table()+'</section></div>';
    }
    const output = query.get("salida");
    if (["marcador","alineacion","tabla","resultados"].includes(output)) {
      document.body.classList.add("ff-clean");
      fill(root,viewMarkup(output));
      return;
    }
    function show() {
      fill(root,viewMarkup(selection.value));
      link.hidden = selection.value === "jornada";
      link.href = "?salida="+selection.value;
    }
    selection.onchange = show;
    show();
  }

  function setup() {
    const preview = document.getElementById("fest-design-preview");
    if (preview) { designPreview(preview); return; }
    app = document.getElementById("fest-app");
    if (app && view !== "panel") document.body.classList.add("overlay");
    if (app && view === "panel") {
      try { session=JSON.parse(sessionStorage.getItem(authStorage)||"null"); } catch {}
      if (isOperator()) setupOperator();
      else if (!configured) {
        app.innerHTML='<section class="fest-panel"><h1>Producción · Fútbol Fest</h1><p>La base compartida está pendiente de conexión.</p><a href="?demo=1">Abrir ensayo local</a></section>';
      } else {
        app.innerHTML='<section class="fest-panel"><h1>Producción · Fútbol Fest</h1><form>'+
          field("Correo",'<input name="email" type="email" autocomplete="username" required>')+
          field("Contraseña",'<input name="password" type="password" autocomplete="current-password" required>')+
          button("Entrar")+'</form><p role="status" id="fest-status"></p></section>';
        status=document.getElementById("fest-status");
        app.querySelector("form").onsubmit=async e=>{
          e.preventDefault();
          e.submitter.disabled=true;
          try {
            session=await request("/auth/v1/token?grant_type=password",{method:"POST",body:Object.fromEntries(new FormData(e.target))});
            if (!isOperator()) { session=null; throw Error("Esta cuenta no tiene permiso de producción."); }
            sessionStorage.setItem(authStorage,JSON.stringify(session));
            setupOperator();
            await refresh();
          } catch (error) { notify(error.message); }
          finally { e.submitter.disabled=false; }
        };
      }
    }
    render();
    if (configured || demo) {
      refresh();
      setInterval(refresh,app || demo ? 3000 : 10000);
      if (demo) addEventListener("storage",event=>{if(event.key===storage) refresh();});
    }
  }
  setup();
})();
