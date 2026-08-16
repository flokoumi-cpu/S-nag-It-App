import { useState, useEffect, useRef, useCallback } from "react";
import {
  Camera, Plus, X, Check, ChevronDown, MapPin, User, Package,
  Clock, RotateCcw, Trash2, Users, ArrowLeft, Image as ImageIcon,
  Folder, ShieldCheck, Lock, Trash, Pencil, Pause, Copy, LogOut
} from "lucide-react";
import { supabase } from "./supabaseClient";

const STATUS = {
  open: { label: "Open", stampClass: "stamp-open" },
  in_progress: { label: "In Progress", stampClass: "stamp-progress" },
  awaiting_approval: { label: "Awaiting Approval", stampClass: "stamp-review" },
  closed: { label: "Closed", stampClass: "stamp-closed" },
};
const PRIORITY = {
  urgent: { label: "Urgent", cls: "pri-urgent" },
  high: { label: "High", cls: "pri-high" },
  medium: { label: "Medium", cls: "pri-medium" },
  low: { label: "Low", cls: "pri-low" },
};
const COLORS = ["#46565F", "#B23A2E", "#C98A2C", "#4F7A5A", "#3E6B8A", "#7A4F6E"];

function uid() { return Math.random().toString(36).slice(2, 9); }
function tagNumber(n) { return "#" + String(n).padStart(4, "0"); }
function fmtDate(ts) { return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" }); }
function isOverdue(targetDate, status) {
  if (!targetDate || status === "closed") return false;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return new Date(targetDate + "T00:00:00") < today;
}
function daysLeft(deletedAt) {
  const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
  const remaining = THIRTY_DAYS - (Date.now() - new Date(deletedAt).getTime());
  return Math.max(0, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
}

function compressToBlob(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const maxW = 900;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.6);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadPhoto(file, projectId) {
  const blob = await compressToBlob(file);
  const path = `${projectId}/${uid()}.jpg`;
  const { error } = await supabase.storage.from("snag-photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return supabase.storage.from("snag-photos").getPublicUrl(path).data.publicUrl;
}

// ============================== ROOT ==============================

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = loading, null = signed out
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setProfile(null); return; }
    (async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
      setProfile(data);
    })();
  }, [session]);

  if (session === undefined) return <Shell><p className="loading-tag">Loading…</p></Shell>;
  if (!session) return <Shell><SignIn /></Shell>;
  if (!profile) return <Shell><ProfileSetup userId={session.user.id} onDone={setProfile} /></Shell>;

  return <Shell><ProjectGate profile={profile} /></Shell>;
}

function Shell({ children }) {
  return (
    <div className="snag-app">
      <style>{CSS}</style>
      {children}
    </div>
  );
}

// ============================== AUTH ==============================

function SignIn() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function sendLink() {
    if (!email.trim()) return;
    setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (error) setErr(error.message); else setSent(true);
  }

  return (
    <div className="auth-screen">
      <h1 className="app-title" style={{ color: "#23262B" }}>S-nag List</h1>
      <p className="app-sub" style={{ color: "#6B6F70" }}>Stop nagging. Start snagging.</p>
      {sent ? (
        <p className="detail-desc" style={{ marginTop: 24 }}>Check {email} for a sign-in link, then come back to this tab.</p>
      ) : (
        <div className="form-body" style={{ padding: 0, marginTop: 24, width: "100%" }}>
          <div className="field">
            <label>Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" />
          </div>
          {err && <p className="permission-note">{err}</p>}
          <button className="btn-primary full" onClick={sendLink} disabled={busy || !email.trim()}>
            {busy ? "Sending…" : "Send sign-in link"}
          </button>
        </div>
      )}
    </div>
  );
}

function ProfileSetup({ userId, onDone }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    const { data, error } = await supabase
      .from("profiles")
      .upsert({ id: userId, name: name.trim(), color })
      .select()
      .single();
    setBusy(false);
    if (!error) onDone(data);
  }

  return (
    <div className="auth-screen">
      <h1 className="app-title" style={{ color: "#23262B" }}>Welcome</h1>
      <p className="app-sub" style={{ color: "#6B6F70" }}>What should we call you?</p>
      <div className="form-body" style={{ padding: 0, marginTop: 24, width: "100%" }}>
        <div className="field">
          <label>Your name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam" />
        </div>
        <div className="field">
          <label>Pick a colour</label>
          <div className="priority-picker">
            {COLORS.map((c) => (
              <button key={c} type="button" className="color-pick" style={{ background: c, borderColor: c === color ? "#23262B" : "transparent" }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        <button className="btn-primary full" onClick={save} disabled={busy || !name.trim()}>Continue</button>
      </div>
    </div>
  );
}

// ============================== PROJECT GATE ==============================

function ProjectGate({ profile }) {
  const [projects, setProjects] = useState(undefined);
  const [currentProjectId, setCurrentProjectId] = useState(() => localStorage.getItem("snaglist-project") || null);

  const loadProjects = useCallback(async () => {
    const { data } = await supabase
      .from("project_members")
      .select("projects(id, name, join_code, owner_id)")
      .eq("user_id", profile.id);
    const list = (data || []).map((r) => r.projects).filter(Boolean);
    setProjects(list);
    if (!currentProjectId && list.length) setCurrentProjectId(list[0].id);
  }, [profile.id, currentProjectId]);

  useEffect(() => { loadProjects(); }, [loadProjects]);

  useEffect(() => {
    if (currentProjectId) localStorage.setItem("snaglist-project", currentProjectId);
  }, [currentProjectId]);

  if (projects === undefined) return <p className="loading-tag">Loading projects…</p>;

  const current = projects.find((p) => p.id === currentProjectId);

  if (!current) {
    return <ProjectOnboarding profile={profile} onCreated={(p) => { loadProjects(); setCurrentProjectId(p.id); }} />;
  }

  return (
    <MainApp
      profile={profile}
      project={current}
      projects={projects}
      onSwitchProject={setCurrentProjectId}
      onProjectsChanged={loadProjects}
    />
  );
}

function ProjectOnboarding({ profile, onCreated }) {
  const [mode, setMode] = useState("create");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function create() {
    if (!name.trim()) return;
    setBusy(true); setErr("");
    const { data, error } = await supabase.rpc("create_project", { p_name: name.trim() });
    setBusy(false);
    if (error) setErr(error.message); else onCreated(data);
  }
  async function join() {
    if (!code.trim()) return;
    setBusy(true); setErr("");
    const { data, error } = await supabase.rpc("join_project", { p_code: code.trim() });
    setBusy(false);
    if (error) setErr(error.message); else onCreated(data);
  }

  return (
    <div className="auth-screen">
      <h1 className="app-title" style={{ color: "#23262B" }}>Hi {profile.name}</h1>
      <p className="app-sub" style={{ color: "#6B6F70" }}>Create a new project or join one with a code</p>
      <div className="toolbar-row" style={{ marginTop: 20, width: "100%" }}>
        <button className={`select-pill ${mode === "create" ? "filter-toggle" : ""}`} onClick={() => setMode("create")}>New project</button>
        <button className={`select-pill ${mode === "join" ? "filter-toggle" : ""}`} onClick={() => setMode("join")}>Join with code</button>
      </div>
      <div className="form-body" style={{ padding: 0, marginTop: 16, width: "100%" }}>
        {mode === "create" ? (
          <>
            <div className="field">
              <label>Project name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Home, or Riverside Site" />
            </div>
            {err && <p className="permission-note">{err}</p>}
            <button className="btn-primary full" onClick={create} disabled={busy || !name.trim()}>Create project</button>
          </>
        ) : (
          <>
            <div className="field">
              <label>6-character join code</label>
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. A1B2C3" maxLength={6} />
            </div>
            {err && <p className="permission-note">{err}</p>}
            <button className="btn-primary full" onClick={join} disabled={busy || !code.trim()}>Join project</button>
          </>
        )}
      </div>
    </div>
  );
}

// ============================== MAIN APP ==============================

function MainApp({ profile, project, projects, onSwitchProject, onProjectsChanged }) {
  const [members, setMembers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [snags, setSnags] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const [view, setView] = useState("list");
  const [selectedId, setSelectedId] = useState(null);
  const [filters, setFilters] = useState({ status: "all", priority: "all", assignee: "all" });
  const [groupBy, setGroupBy] = useState("location");
  const [showFilters, setShowFilters] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  const loadMembers = useCallback(async () => {
    const { data } = await supabase.from("project_members").select("profiles(id, name, color)").eq("project_id", project.id);
    setMembers((data || []).map((r) => r.profiles).filter(Boolean));
  }, [project.id]);

  const loadLocations = useCallback(async () => {
    const { data } = await supabase.from("locations").select("name").eq("project_id", project.id).order("name");
    setLocations((data || []).map((l) => l.name));
  }, [project.id]);

  const loadSnags = useCallback(async () => {
    const { data } = await supabase.from("snags").select("*").eq("project_id", project.id).order("number", { ascending: false });
    setSnags(data || []);
    setLoaded(true);
  }, [project.id]);

  useEffect(() => {
    setLoaded(false);
    loadMembers(); loadLocations(); loadSnags();
  }, [loadMembers, loadLocations, loadSnags]);

  useEffect(() => {
    const channel = supabase
      .channel(`snags-${project.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "snags", filter: `project_id=eq.${project.id}` }, () => loadSnags())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [project.id, loadSnags]);

  function openLightbox(photos, index) {
    if (!photos || photos.length === 0) return;
    setLightbox({ photos, index });
  }

  async function addLocation(name) {
    if (!name || locations.some((l) => l.toLowerCase() === name.toLowerCase())) return;
    await supabase.from("locations").insert({ project_id: project.id, name });
    loadLocations();
  }

  async function addSnag(payload) {
    await supabase.from("snags").insert({ ...payload, project_id: project.id, creator: profile.id });
    setView("list");
  }
  async function updateSnag(id, patch) {
    await supabase.from("snags").update(patch).eq("id", id);
  }
  async function softDeleteSnag(id) {
    await supabase.from("snags").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    setView("list"); setSelectedId(null);
  }
  async function restoreSnag(id) {
    await supabase.from("snags").update({ deleted_at: null }).eq("id", id);
  }

  if (!loaded) return <p className="loading-tag">Loading S-nag List…</p>;

  const activeSnags = snags.filter((s) => !s.deleted_at);
  const deletedSnags = snags.filter((s) => s.deleted_at && s.creator === profile.id);
  const filtered = activeSnags.filter((s) => {
    if (filters.status !== "all" && s.status !== filters.status) return false;
    if (filters.priority !== "all" && s.priority !== filters.priority) return false;
    if (filters.assignee !== "all") {
      if (filters.assignee === "unassigned" && s.assignee) return false;
      if (filters.assignee !== "unassigned" && s.assignee !== filters.assignee) return false;
    }
    return true;
  });
  const counts = {
    open: activeSnags.filter((s) => s.status === "open").length,
    in_progress: activeSnags.filter((s) => s.status === "in_progress").length,
    awaiting_approval: activeSnags.filter((s) => s.status === "awaiting_approval").length,
    closed: activeSnags.filter((s) => s.status === "closed").length,
  };
  const selected = snags.find((s) => s.id === selectedId) || null;

  return (
    <>
      {view === "list" && (
        <ListView
          profile={profile} project={project} projects={projects} members={members}
          filtered={filtered} counts={counts} filters={filters} setFilters={setFilters}
          groupBy={groupBy} setGroupBy={setGroupBy} showFilters={showFilters} setShowFilters={setShowFilters}
          onOpen={(id) => { setSelectedId(id); setView("detail"); }}
          onAdd={() => setView("add")} onPeople={() => setView("people")} onProjects={() => setView("projects")}
          onRecycle={() => setView("recycle")} recycleCount={deletedSnags.length} onPhotoTap={openLightbox}
        />
      )}
      {view === "add" && (
        <AddView project={project} locations={locations} members={members} onCancel={() => setView("list")} onSave={addSnag} addLocation={addLocation} />
      )}
      {view === "detail" && selected && (
        <DetailView
          snag={selected} project={project} members={members} locations={locations} profile={profile}
          onBack={() => { setView("list"); setSelectedId(null); }}
          onUpdate={(patch) => updateSnag(selected.id, patch)}
          onDelete={() => softDeleteSnag(selected.id)}
          onPhotoTap={openLightbox} addLocation={addLocation}
        />
      )}
      {view === "people" && (
        <PeopleView project={project} members={members} profile={profile} onBack={() => setView("list")} onChanged={loadMembers} />
      )}
      {view === "projects" && (
        <ProjectsView projects={projects} currentId={project.id} onBack={() => setView("list")} onSwitch={onSwitchProject} onCreated={onProjectsChanged} />
      )}
      {view === "recycle" && (
        <RecycleView items={deletedSnags} members={members} onBack={() => setView("list")} onRestore={restoreSnag} />
      )}
      {lightbox && <Lightbox photos={lightbox.photos} index={lightbox.index} onClose={() => setLightbox(null)} />}
    </>
  );
}

function StatusStamp({ status }) { const s = STATUS[status]; return <span className={`stamp ${s.stampClass}`}>{s.label}</span>; }
function PriorityDot({ priority }) { const p = PRIORITY[priority]; return <span className={`pri-dot ${p.cls}`}><span className="pri-dot-inner" />{p.label}</span>; }
function personName(members, id) { return members.find((p) => p.id === id)?.name || null; }

function Lightbox({ photos, index, onClose }) {
  const [i, setI] = useState(index);
  const trackRef = useRef(null);
  useEffect(() => { if (trackRef.current) trackRef.current.scrollTo({ left: i * trackRef.current.clientWidth }); }, []);
  function handleScroll() {
    const el = trackRef.current; if (!el) return;
    const n = Math.round(el.scrollLeft / el.clientWidth);
    if (n !== i) setI(n);
  }
  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <button className="lightbox-close" onClick={onClose}><X size={22} /></button>
      {photos.length > 1 && <span className="lightbox-counter">{i + 1} / {photos.length}</span>}
      <div className="lightbox-track" ref={trackRef} onScroll={handleScroll} onClick={(e) => e.stopPropagation()}>
        {photos.map((p, idx) => <div className="lightbox-slide" key={idx}><img src={p} alt="" /></div>)}
      </div>
    </div>
  );
}

// ============================== LIST ==============================

function ListView({ profile, project, projects, members, filtered, counts, filters, setFilters, groupBy, setGroupBy, showFilters, setShowFilters, onOpen, onAdd, onPeople, onProjects, onRecycle, recycleCount, onPhotoTap }) {
  let groups = [];
  if (groupBy === "none") groups = [{ key: "All Snags", items: filtered }];
  else if (groupBy === "location") {
    const by = {}; filtered.forEach((s) => { const k = s.location || "Unspecified"; (by[k] = by[k] || []).push(s); });
    groups = Object.entries(by).map(([key, items]) => ({ key, items }));
  } else {
    const by = {}; filtered.forEach((s) => { const k = personName(members, s.assignee) || "Unassigned"; (by[k] = by[k] || []).push(s); });
    groups = Object.entries(by).map(([key, items]) => ({ key, items }));
  }

  return (
    <div>
      <header className="app-header">
        <div className="header-top">
          <div>
            <h1 className="app-title">S-nag List</h1>
            <p className="app-sub">Stop nagging. Start snagging.</p>
          </div>
          <div className="header-icons">
            <button className="icon-btn" onClick={onRecycle} title="Recycle bin">
              <Trash size={17} />
              {recycleCount > 0 && <span className="badge">{recycleCount}</span>}
            </button>
            <button className="icon-btn" onClick={onPeople} title="People"><Users size={17} /></button>
            <button className="icon-btn" onClick={onProjects} title="Projects"><Folder size={17} /></button>
          </div>
        </div>
        <div className="context-row">
          <button className="select-pill dark project-pill" onClick={onProjects}><Folder size={13} /> {project.name} <ChevronDown size={12} /></button>
          <span className="select-pill dark project-pill">{profile.name}</span>
        </div>
        <div className="stat-strip">
          <div className="stat-chip stat-open"><span className="stat-num">{counts.open}</span><span className="stat-label">Open</span></div>
          <div className="stat-chip stat-progress"><span className="stat-num">{counts.in_progress}</span><span className="stat-label">In Progress</span></div>
          <div className="stat-chip stat-review"><span className="stat-num">{counts.awaiting_approval}</span><span className="stat-label">Review</span></div>
          <div className="stat-chip stat-closed"><span className="stat-num">{counts.closed}</span><span className="stat-label">Closed</span></div>
        </div>
      </header>

      <div className="toolbar">
        <div className="toolbar-row">
          <select className="select-pill" value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
            <option value="location">Group by location</option>
            <option value="assignee">Group by person</option>
            <option value="none">No grouping</option>
          </select>
          <button className="select-pill filter-toggle" onClick={() => setShowFilters((v) => !v)}>
            Filters <ChevronDown size={14} style={{ transform: showFilters ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
          </button>
        </div>
        {showFilters && (
          <div className="filter-row">
            <select className="select-pill small" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
              <option value="all">Any status</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="select-pill small" value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}>
              <option value="all">Any priority</option>
              {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="select-pill small" value={filters.assignee} onChange={(e) => setFilters((f) => ({ ...f, assignee: e.target.value }))}>
              <option value="all">Anyone</option>
              <option value="unassigned">Unassigned</option>
              {members.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
      </div>

      <main className="list-main">
        {filtered.length === 0 && (
          <div className="empty-state"><p>No Snags match this view.</p><p className="empty-sub">Tap the + button to log something that needs fixing.</p></div>
        )}
        {groups.map((g) => (
          <section key={g.key} className="group-section">
            {groupBy !== "none" && <h2 className="group-heading"><MapPin size={13} /> {g.key}</h2>}
            <div className="card-grid">
              {g.items.map((s) => <SnagCard key={s.id} snag={s} members={members} onOpen={() => onOpen(s.id)} onPhotoTap={onPhotoTap} />)}
            </div>
          </section>
        ))}
      </main>
      <button className="fab" onClick={onAdd} title="Log a new Snag"><Plus size={24} /></button>
    </div>
  );
}

function SnagCard({ snag, members, onOpen, onPhotoTap }) {
  const person = members.find((p) => p.id === snag.assignee);
  const photos = snag.photos || [];
  return (
    <div className="card-tag" onClick={onOpen}>
      <span className="hole-punch" />
      <div className="card-tag-top">
        <span className="tag-number">{tagNumber(snag.number)}</span>
        <StatusStamp status={snag.status} />
      </div>
      <div className="card-photo">
        {photos.length > 0 ? (
          <div className="card-photo-strip" onClick={(e) => e.stopPropagation()}>
            {photos.map((p, i) => <img key={i} src={p} alt="" onClick={() => onPhotoTap(photos, i)} />)}
          </div>
        ) : <ImageIcon size={26} className="no-photo-icon" />}
        {photos.length > 1 && <span className="photo-count">{photos.length}</span>}
        {isOverdue(snag.target_date, snag.status) && <span className="overdue-ribbon">OVERDUE</span>}
      </div>
      <h3 className="card-title">{snag.title}</h3>
      <div className="card-meta-row">
        <PriorityDot priority={snag.priority} />
        {snag.requires_approval && <span className="approval-flag" title="Requires approval to close"><Lock size={10} /></span>}
        {snag.target_date && <span className="date-chip"><Clock size={10} /> {fmtDate(snag.target_date + "T00:00:00")}</span>}
        {snag.pending_target_date !== null && snag.pending_target_date !== undefined && (
          <span className="pending-flag" title="Date change awaiting approval"><Clock size={10} /> Pending</span>
        )}
        {person && <span className="assignee-chip" style={{ "--pc": person.color }}>{person.name}</span>}
      </div>
    </div>
  );
}

// ============================== ADD ==============================

function AddView({ project, locations, members, onCancel, onSave, addLocation }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState(locations[0] || "");
  const [customLocation, setCustomLocation] = useState("");
  const [priority, setPriority] = useState("medium");
  const [assignee, setAssignee] = useState("");
  const [materials, setMaterials] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [photos, setPhotos] = useState([]);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  async function handlePhotos(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setBusy(true);
    try {
      const urls = await Promise.all(files.map((f) => uploadPhoto(f, project.id)));
      setPhotos((prev) => [...prev, ...urls]);
    } catch (err) { alert("Photo upload failed: " + err.message); }
    setBusy(false);
    e.target.value = "";
  }
  function removePhoto(idx) { setPhotos((prev) => prev.filter((_, i) => i !== idx)); }

  async function handleSubmit() {
    if (!title.trim()) return;
    const finalLocation = location === "__custom__" ? customLocation.trim() : location;
    if (location === "__custom__" && finalLocation) await addLocation(finalLocation);
    onSave({
      title: title.trim(), description: description.trim(), location: finalLocation,
      priority, status: "open", assignee: assignee || null, materials: materials.trim(),
      photos, after_photo: null, requires_approval: requiresApproval, target_date: targetDate || null,
    });
  }

  return (
    <div className="detail-view">
      <div className="detail-header">
        <button className="icon-btn" onClick={onCancel}><ArrowLeft size={18} /></button>
        <h2 className="detail-header-title">Log a Snag</h2>
        <span style={{ width: 34 }} />
      </div>
      <div className="form-body">
        <div className="field">
          <label><Camera size={13} /> Photos</label>
          <div className="photo-multi-grid">
            {photos.map((p, i) => (
              <div key={i} className="photo-thumb"><img src={p} alt="" /><button type="button" className="photo-thumb-remove" onClick={() => removePhoto(i)}><X size={12} /></button></div>
            ))}
            <button type="button" className="photo-thumb-add" onClick={() => fileRef.current?.click()}><Camera size={20} /><span>{busy ? "…" : "Add"}</span></button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple onChange={handlePhotos} hidden />
        </div>

        <div className="field"><label>Snag Summary</label><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Loose stair banister" /></div>
        <div className="field"><label>Details (optional)</label><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Any extra context that will help whoever fixes it" /></div>

        <div className="field">
          <label><MapPin size={13} /> Location</label>
          <select value={location} onChange={(e) => setLocation(e.target.value)}>
            {locations.map((l) => <option key={l} value={l}>{l}</option>)}
            <option value="__custom__">+ Add new location</option>
          </select>
          {location === "__custom__" && <input className="mt-sm" value={customLocation} onChange={(e) => setCustomLocation(e.target.value)} placeholder="Name this location" />}
        </div>

        <div className="field">
          <label>Priority</label>
          <div className="priority-picker">
            {Object.entries(PRIORITY).map(([k, v]) => (
              <button key={k} type="button" className={`pri-pick ${v.cls} ${priority === k ? "active" : ""}`} onClick={() => setPriority(k)}>{v.label}</button>
            ))}
          </div>
        </div>

        <div className="field">
          <label><User size={13} /> Assign to</label>
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Leave unassigned</option>
            {members.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>

        <div className="field"><label><Clock size={13} /> Target date (optional)</label><input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></div>
        <div className="field"><label><Package size={13} /> Materials needed (optional)</label><input value={materials} onChange={(e) => setMaterials(e.target.value)} placeholder="e.g. 2x screws, wood filler" /></div>

        <div className="toggle-field">
          <div>
            <label className="toggle-label"><ShieldCheck size={14} /> Requires approval to close</label>
            <p className="toggle-hint">As the creator, only you can close or delete this Snag until it's done. You can change this anytime.</p>
          </div>
          <button type="button" className={`switch ${requiresApproval ? "on" : ""}`} onClick={() => setRequiresApproval((v) => !v)}><span className="switch-knob" /></button>
        </div>

        <button className="btn-primary full" onClick={handleSubmit} disabled={!title.trim()}>Save Snag</button>
      </div>
    </div>
  );
}

// ============================== DETAIL ==============================

function DetailView({ snag, project, members, locations, profile, onBack, onUpdate, onDelete, onPhotoTap, addLocation }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const fileRef = useRef(null);
  const editFileRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const isCreator = snag.creator === profile.id;
  const isAssignee = snag.assignee === profile.id;
  const canManageLifecycle = !snag.requires_approval || isCreator;
  const canToggleApproval = isCreator && snag.status !== "closed";
  const creatorName = personName(members, snag.creator) || "Unknown";

  function startEdit() {
    setEditForm({ title: snag.title, description: snag.description || "", location: snag.location || (locations[0] || ""), customLocation: "", priority: snag.priority, materials: snag.materials || "", photos: snag.photos || [] });
    setIsEditing(true);
  }
  async function saveEdit() {
    if (!editForm.title.trim()) return;
    const finalLocation = editForm.location === "__custom__" ? editForm.customLocation.trim() : editForm.location;
    if (editForm.location === "__custom__" && finalLocation) await addLocation(finalLocation);
    await onUpdate({ title: editForm.title.trim(), description: editForm.description.trim(), location: finalLocation, priority: editForm.priority, materials: editForm.materials.trim(), photos: editForm.photos });
    setIsEditing(false); setEditForm(null);
  }
  function cancelEdit() { setIsEditing(false); setEditForm(null); }

  async function handleEditPhotos(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setBusy(true);
    try {
      const urls = await Promise.all(files.map((f) => uploadPhoto(f, project.id)));
      setEditForm((f) => ({ ...f, photos: [...f.photos, ...urls] }));
    } catch (err) { alert("Photo upload failed: " + err.message); }
    setBusy(false);
    e.target.value = "";
  }
  function removeEditPhoto(idx) { setEditForm((f) => ({ ...f, photos: f.photos.filter((_, i) => i !== idx) })); }

  async function handleAfterPhoto(e) {
    const file = e.target.files[0];
    if (!file) return;
    setBusy(true);
    try { await onUpdate({ after_photo: await uploadPhoto(file, project.id) }); } catch (err) { alert("Photo upload failed: " + err.message); }
    setBusy(false);
  }

  return (
    <div className="detail-view">
      <div className="detail-header">
        <button className="icon-btn" onClick={onBack}><ArrowLeft size={18} /></button>
        <h2 className="detail-header-title">{tagNumber(snag.number)}</h2>
        {!isEditing ? (
          <div className="header-icons">
            {isCreator && <button className="icon-btn" onClick={startEdit} title="Edit Snag"><Pencil size={16} /></button>}
            {canManageLifecycle ? <button className="icon-btn danger" onClick={() => setConfirmDelete(true)}><Trash2 size={17} /></button> : <span style={{ width: 34 }} />}
          </div>
        ) : <span style={{ width: 34 }} />}
      </div>

      {confirmDelete && (
        <div className="confirm-bar">
          <span>Move this Snag to the recycle bin?</span>
          <div><button className="btn-secondary small" onClick={() => setConfirmDelete(false)}>Cancel</button><button className="btn-danger small" onClick={onDelete}>Delete</button></div>
        </div>
      )}

      <div className="form-body">
        {!isEditing && (
          <div className="photo-pair">
            <div className="photo-block">
              <span className="photo-block-label">Before</span>
              {snag.photos && snag.photos.length > 0 ? (
                <div className="photo-gallery">{snag.photos.map((p, i) => <img key={i} src={p} alt="" className="gallery-photo" onClick={() => onPhotoTap(snag.photos, i)} />)}</div>
              ) : <div className="photo-placeholder static"><ImageIcon size={24} /></div>}
            </div>
            <div className="photo-block">
              <span className="photo-block-label">After</span>
              {snag.after_photo ? (
                <div className="photo-with-action">
                  <img src={snag.after_photo} className="photo-preview" alt="" onClick={() => onPhotoTap([snag.after_photo], 0)} />
                  <button type="button" className="photo-retake-btn" onClick={() => fileRef.current?.click()}><Camera size={13} /></button>
                </div>
              ) : (
                <label className="photo-upload-inline" onClick={() => fileRef.current?.click()}><div className="photo-placeholder static"><Camera size={22} /><span>{busy ? "…" : "Add"}</span></div></label>
              )}
              <input ref={fileRef} type="file" accept="image/*" onChange={handleAfterPhoto} hidden />
            </div>
          </div>
        )}

        <div className="detail-top-row"><StatusStamp status={snag.status} /><PriorityDot priority={snag.priority} /></div>

        {!isEditing && (
          <>
            <h1 className="detail-title">{snag.title}</h1>
            {snag.description && <p className="detail-desc">{snag.description}</p>}
            <div className="detail-facts">
              <div className="fact"><MapPin size={14} /> {snag.location || "No location set"}</div>
              {snag.materials && <div className="fact"><Package size={14} /> {snag.materials}</div>}
              <div className="fact"><Clock size={14} /> Logged {fmtDate(snag.created_at)} by {creatorName}</div>
            </div>
          </>
        )}

        {isEditing ? (
          <div className="edit-form">
            <div className="field">
              <label><Camera size={13} /> Photos</label>
              <div className="photo-multi-grid">
                {editForm.photos.map((p, i) => <div key={i} className="photo-thumb"><img src={p} alt="" /><button type="button" className="photo-thumb-remove" onClick={() => removeEditPhoto(i)}><X size={12} /></button></div>)}
                <button type="button" className="photo-thumb-add" onClick={() => editFileRef.current?.click()}><Camera size={20} /><span>{busy ? "…" : "Add"}</span></button>
              </div>
              <input ref={editFileRef} type="file" accept="image/*" multiple onChange={handleEditPhotos} hidden />
            </div>
            <div className="field"><label>Snag Summary</label><input value={editForm.title} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} /></div>
            <div className="field"><label>Details</label><textarea rows={3} value={editForm.description} onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))} /></div>
            <div className="field">
              <label><MapPin size={13} /> Location</label>
              <select value={editForm.location} onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))}>
                {locations.map((l) => <option key={l} value={l}>{l}</option>)}
                <option value="__custom__">+ Add new location</option>
              </select>
              {editForm.location === "__custom__" && <input className="mt-sm" value={editForm.customLocation} onChange={(e) => setEditForm((f) => ({ ...f, customLocation: e.target.value }))} placeholder="Name this location" />}
            </div>
            <div className="field">
              <label>Priority</label>
              <div className="priority-picker">
                {Object.entries(PRIORITY).map(([k, v]) => (
                  <button key={k} type="button" className={`pri-pick ${v.cls} ${editForm.priority === k ? "active" : ""}`} onClick={() => setEditForm((f) => ({ ...f, priority: k }))}>{v.label}</button>
                ))}
              </div>
            </div>
            <div className="field"><label><Package size={13} /> Materials needed</label><input value={editForm.materials} onChange={(e) => setEditForm((f) => ({ ...f, materials: e.target.value }))} /></div>
            <div className="action-row">
              <button className="btn-primary" onClick={saveEdit} disabled={!editForm.title.trim()}>Save changes</button>
              <button className="btn-secondary" onClick={cancelEdit}>Cancel</button>
            </div>
          </div>
        ) : (
          <>
            <div className="field">
              <label><User size={13} /> Assigned to</label>
              <select value={snag.assignee || ""} onChange={(e) => {
                const newAssignee = e.target.value || null;
                if (snag.status === "in_progress" && newAssignee !== snag.assignee) onUpdate({ assignee: newAssignee, status: "open" });
                else onUpdate({ assignee: newAssignee });
              }}>
                <option value="">Unassigned</option>
                {members.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>

            <div className="field">
              <label><Clock size={13} /> Target date</label>
              {(isCreator || isAssignee) ? (
                <input type="date" value={(snag.pending_target_date !== null && snag.pending_target_date !== undefined) ? snag.pending_target_date : (snag.target_date || "")}
                  disabled={(snag.pending_target_date !== null && snag.pending_target_date !== undefined) && !isCreator}
                  onChange={(e) => {
                    const newDate = e.target.value || null;
                    if (isCreator) onUpdate({ target_date: newDate, pending_target_date: null, pending_target_date_by: null });
                    else onUpdate({ pending_target_date: newDate, pending_target_date_by: profile.id });
                  }} />
              ) : <p className="detail-desc">{snag.target_date ? fmtDate(snag.target_date + "T00:00:00") : "No target date set"}</p>}

              {snag.pending_target_date !== null && snag.pending_target_date !== undefined && (
                isCreator ? (
                  <div className="pending-date-bar">
                    <span>{personName(members, snag.pending_target_date_by) || "Assignee"} requested to change the date to <strong>{snag.pending_target_date ? fmtDate(snag.pending_target_date + "T00:00:00") : "no date"}</strong></span>
                    <div>
                      <button className="btn-secondary small" onClick={() => onUpdate({ pending_target_date: null, pending_target_date_by: null })}>Decline</button>
                      <button className="btn-primary small" onClick={() => onUpdate({ target_date: snag.pending_target_date, pending_target_date: null, pending_target_date_by: null })}>Accept</button>
                    </div>
                  </div>
                ) : <p className="permission-note"><Clock size={12} /> Requested change to {snag.pending_target_date ? fmtDate(snag.pending_target_date + "T00:00:00") : "no date"} — waiting on {creatorName} to accept.</p>
              )}
              {isOverdue(snag.target_date, snag.status) && <p className="permission-note"><Clock size={12} /> Overdue — was due {fmtDate(snag.target_date + "T00:00:00")}</p>}
            </div>

            <div className="toggle-field">
              <div>
                <label className="toggle-label"><ShieldCheck size={14} /> Requires approval to close</label>
                <p className="toggle-hint">{isCreator ? "Only you can change this while it's open." : `Only ${creatorName} can change this.`}</p>
              </div>
              <button type="button" className={`switch ${snag.requires_approval ? "on" : ""}`} disabled={!canToggleApproval} onClick={() => onUpdate({ requires_approval: !snag.requires_approval })}><span className="switch-knob" /></button>
            </div>

            {!canManageLifecycle && snag.status !== "closed" && <p className="permission-note"><Lock size={12} /> This Snag requires approval. Only {creatorName} can mark it done or delete it.</p>}

            <div className="action-row">
              {snag.status === "open" && (
                <>
                  <button className="btn-primary" onClick={() => onUpdate({ status: "in_progress" })}>Start work</button>
                  {canManageLifecycle && <button className="btn-secondary" onClick={() => onUpdate({ status: "closed" })}>Mark done</button>}
                </>
              )}
              {snag.status === "in_progress" && (
                <>
                  <button className="btn-primary" onClick={() => onUpdate({ status: "awaiting_approval" })}>Send for approval</button>
                  <button className="btn-secondary" onClick={() => onUpdate({ status: "open" })}><Pause size={15} /> Pause work</button>
                  {canManageLifecycle && <button className="btn-secondary" onClick={() => onUpdate({ status: "closed" })}>Mark done</button>}
                </>
              )}
              {snag.status === "awaiting_approval" && (
                <>
                  {canManageLifecycle && <button className="btn-primary" onClick={() => onUpdate({ status: "closed" })}><Check size={15} /> Approve &amp; close</button>}
                  <button className="btn-secondary" onClick={() => onUpdate({ status: "in_progress" })}>Send back</button>
                </>
              )}
              {snag.status === "closed" && canManageLifecycle && <button className="btn-secondary" onClick={() => onUpdate({ status: "open" })}><RotateCcw size={15} /> Reopen</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ============================== PEOPLE ==============================

function PeopleView({ project, members, profile, onBack, onChanged }) {
  const [copied, setCopied] = useState(false);

  function copyCode() {
    navigator.clipboard.writeText(project.join_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function removeMember(userId) {
    if (userId === project.owner_id) return;
    await supabase.from("project_members").delete().eq("project_id", project.id).eq("user_id", userId);
    onChanged();
  }

  return (
    <div className="detail-view">
      <div className="detail-header"><button className="icon-btn" onClick={onBack}><ArrowLeft size={18} /></button><h2 className="detail-header-title">People</h2><span style={{ width: 34 }} /></div>
      <div className="form-body">
        <p className="detail-desc">Everyone in "{project.name}". Share the join code below to invite household members or crew.</p>
        <div className="pending-date-bar" style={{ background: "#F2F0E8", borderColor: "#C9C4B6" }}>
          <span>Join code: <strong style={{ fontFamily: "monospace", fontSize: 16 }}>{project.join_code}</strong></span>
          <div><button className="btn-secondary small" onClick={copyCode}><Copy size={12} /> {copied ? "Copied" : "Copy"}</button></div>
        </div>
        <div className="people-list">
          {members.map((p) => (
            <div key={p.id} className="person-row">
              <span className="person-dot" style={{ background: p.color }} />
              <span className="person-name">{p.name}{p.id === profile.id ? " (you)" : ""}{p.id === project.owner_id ? " · owner" : ""}</span>
              {p.id !== project.owner_id && p.id !== profile.id && (
                <button className="icon-btn small" onClick={() => removeMember(p.id)}><X size={14} /></button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================== PROJECTS ==============================

function ProjectsView({ projects, currentId, onBack, onSwitch, onCreated }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function create() {
    if (!name.trim()) return;
    setBusy(true); setErr("");
    const { data, error } = await supabase.rpc("create_project", { p_name: name.trim() });
    setBusy(false);
    if (error) setErr(error.message); else { onCreated(); onSwitch(data.id); onBack(); }
  }
  async function join() {
    if (!code.trim()) return;
    setBusy(true); setErr("");
    const { data, error } = await supabase.rpc("join_project", { p_code: code.trim() });
    setBusy(false);
    if (error) setErr(error.message); else { onCreated(); onSwitch(data.id); onBack(); }
  }

  return (
    <div className="detail-view">
      <div className="detail-header"><button className="icon-btn" onClick={onBack}><ArrowLeft size={18} /></button><h2 className="detail-header-title">Projects</h2><span style={{ width: 34 }} /></div>
      <div className="form-body">
        <div className="people-list">
          {projects.map((p) => (
            <div key={p.id} className={`person-row ${p.id === currentId ? "active" : ""}`}>
              <span className="person-name" onClick={() => { onSwitch(p.id); onBack(); }}>{p.name}</span>
              <span className="recycle-days">{p.join_code}</span>
            </div>
          ))}
        </div>
        <div className="field">
          <label>New project</label>
          <div className="add-person-row"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riverside Site" /><button className="btn-primary" onClick={create} disabled={busy}><Plus size={16} /></button></div>
        </div>
        <div className="field">
          <label>Join with a code</label>
          <div className="add-person-row"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="A1B2C3" maxLength={6} /><button className="btn-primary" onClick={join} disabled={busy}><Plus size={16} /></button></div>
        </div>
        {err && <p className="permission-note">{err}</p>}
        <button className="btn-secondary full" onClick={() => supabase.auth.signOut()}><LogOut size={15} /> Sign out</button>
      </div>
    </div>
  );
}

// ============================== RECYCLE ==============================

function RecycleView({ items, onBack, onRestore }) {
  return (
    <div className="detail-view">
      <div className="detail-header"><button className="icon-btn" onClick={onBack}><ArrowLeft size={18} /></button><h2 className="detail-header-title">Recycle bin</h2><span style={{ width: 34 }} /></div>
      <div className="form-body">
        <p className="detail-desc">Snags you created that were deleted. Kept for 30 days before being removed for good.</p>
        {items.length === 0 && <div className="empty-state"><p>Nothing here right now.</p></div>}
        <div className="people-list">
          {items.map((s) => (
            <div key={s.id} className="person-row">
              <span className="person-name">{tagNumber(s.number)} — {s.title}<span className="recycle-days"> · {daysLeft(s.deleted_at)}d left</span></span>
              <button className="btn-secondary small" onClick={() => onRestore(s.id)}>Restore</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================== STYLES ==============================

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap');

.snag-app {
  --paper: #E8E5DC; --paper-card: #F2F0E8; --ink: #23262B; --ink-soft: #6B6F70;
  --steel: #46565F; --steel-dark: #333F46; --line: #C9C4B6;
  --red: #B23A2E; --amber: #C98A2C; --green: #4F7A5A; --blue: #3E6B8A;
  font-family: 'Inter', sans-serif; background: var(--paper); color: var(--ink);
  min-height: 100vh; max-width: 480px; margin: 0 auto; position: relative; padding-bottom: 40px;
}
.snag-app * { box-sizing: border-box; }
.loading-tag { font-family: 'IBM Plex Mono', monospace; color: var(--ink-soft); letter-spacing: 0.05em; display: flex; align-items: center; justify-content: center; height: 100vh; }

.auth-screen { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; padding: 32px 24px; text-align: center; }
.color-pick { width: 34px; height: 34px; border-radius: 50%; border: 3px solid transparent; cursor: pointer; }

.app-header { background: var(--steel-dark); color: var(--paper-card); padding: 20px 18px 16px; border-bottom: 3px solid var(--ink); }
.header-top { display: flex; justify-content: space-between; align-items: flex-start; }
.app-title { font-family: 'Oswald', sans-serif; font-size: 24px; font-weight: 700; letter-spacing: 0.03em; margin: 0; text-transform: uppercase; }
.app-sub { font-size: 12px; color: #B7C1C6; margin: 2px 0 0; }
.header-icons { display: flex; gap: 6px; }
.icon-btn { position: relative; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); color: inherit; width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.icon-btn.small { width: 26px; height: 26px; background: transparent; border: none; color: var(--ink-soft); }
.icon-btn.danger { color: var(--red); background: transparent; border: none; }
.badge { position: absolute; top: -5px; right: -5px; background: var(--red); color: white; font-size: 9px; font-weight: 700; border-radius: 8px; min-width: 15px; height: 15px; display: flex; align-items: center; justify-content: center; padding: 0 3px; }

.context-row { display: flex; gap: 8px; margin-top: 12px; }
.select-pill.dark { background: rgba(255,255,255,0.08); color: var(--paper-card); border: 1px solid rgba(255,255,255,0.18); flex: 1; }
.project-pill { display: flex; align-items: center; gap: 5px; justify-content: center; cursor: pointer; }

.stat-strip { display: flex; gap: 8px; margin-top: 14px; }
.stat-chip { flex: 1; background: rgba(255,255,255,0.06); border-radius: 8px; padding: 8px 4px; text-align: center; border-top: 3px solid var(--ink-soft); }
.stat-chip.stat-open { border-top-color: var(--red); }
.stat-chip.stat-progress { border-top-color: var(--amber); }
.stat-chip.stat-review { border-top-color: var(--blue); }
.stat-chip.stat-closed { border-top-color: var(--green); }
.stat-num { display: block; font-family: 'Oswald', sans-serif; font-size: 20px; font-weight: 600; }
.stat-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.06em; color: #B7C1C6; }

.toolbar { padding: 12px 18px 0; }
.toolbar-row { display: flex; gap: 8px; }
.select-pill { font-family: 'Inter', sans-serif; font-size: 12.5px; background: var(--paper-card); border: 1px solid var(--line); border-radius: 20px; padding: 7px 12px; color: var(--ink); flex: 1; cursor: pointer; }
.select-pill.small { flex: 1; }
.filter-toggle { display: flex; align-items: center; justify-content: center; gap: 4px; flex: none; }
.filter-row { display: flex; gap: 8px; margin-top: 8px; }

.list-main { padding: 14px 18px 90px; }
.empty-state { text-align: center; padding: 50px 20px; color: var(--ink-soft); }
.empty-sub { font-size: 12.5px; margin-top: 4px; }

.group-section { margin-bottom: 20px; }
.group-heading { display: flex; align-items: center; gap: 5px; font-family: 'Oswald', sans-serif; font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--steel-dark); margin: 0 0 8px; }
.card-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }

.card-tag { position: relative; overflow: hidden; background: var(--paper-card); border: 1px solid var(--line); border-radius: 4px; padding: 12px 10px 10px; cursor: pointer; box-shadow: 1px 2px 0 rgba(35,38,43,0.08); transition: transform .1s; }
.card-tag:active { transform: scale(0.98); }
.hole-punch { position: absolute; top: 8px; left: 8px; width: 8px; height: 8px; border-radius: 50%; background: var(--paper); border: 1.5px solid var(--line); }
.card-tag-top { display: flex; justify-content: space-between; align-items: center; margin-left: 14px; margin-bottom: 8px; }
.tag-number { font-family: 'IBM Plex Mono', monospace; font-size: 10px; color: var(--ink-soft); }

.card-photo { position: relative; width: 100%; height: 80px; background: var(--paper); border-radius: 3px; overflow: hidden; margin-bottom: 8px; }
.card-photo-strip { display: flex; height: 100%; overflow-x: auto; scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch; }
.card-photo-strip img { width: 100%; height: 100%; object-fit: cover; flex-shrink: 0; scroll-snap-align: start; }
.card-photo .no-photo-icon { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); }

.card-title { font-size: 13px; font-weight: 600; margin: 0 0 8px; line-height: 1.3; }
.card-meta-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.approval-flag { display: inline-flex; align-items: center; color: var(--steel-dark); background: var(--line); border-radius: 50%; width: 16px; height: 16px; justify-content: center; }

.assignee-chip { font-size: 10.5px; padding: 2px 8px; border-radius: 10px; background: color-mix(in srgb, var(--pc) 18%, white); color: var(--pc); font-weight: 600; border: 1px solid color-mix(in srgb, var(--pc) 35%, white); }
.date-chip { display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; padding: 2px 8px; border-radius: 10px; background: var(--paper); color: var(--ink-soft); border: 1px solid var(--line); font-weight: 500; }
.pending-flag { display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; padding: 2px 8px; border-radius: 10px; background: #F3E4C8; color: var(--amber); border: 1px solid var(--amber); font-weight: 600; }
.pending-date-bar { display: flex; flex-direction: column; gap: 8px; background: #F3E4C8; border: 1px solid var(--amber); border-radius: 8px; padding: 10px 12px; margin-top: 8px; font-size: 12.5px; color: var(--steel-dark); }
.pending-date-bar div { display: flex; gap: 8px; justify-content: flex-end; }

.stamp { display: inline-block; font-family: 'Oswald', sans-serif; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; padding: 3px 8px; border: 1.5px dashed; border-radius: 3px; transform: rotate(-2deg); }
.stamp-open { color: var(--red); border-color: var(--red); }
.stamp-progress { color: var(--amber); border-color: var(--amber); }
.stamp-review { color: var(--blue); border-color: var(--blue); }
.stamp-closed { color: var(--green); border-color: var(--green); }

.pri-dot { display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; color: var(--ink-soft); font-weight: 500; }
.pri-dot-inner { width: 7px; height: 7px; border-radius: 50%; }
.pri-urgent .pri-dot-inner { background: var(--red); }
.pri-high .pri-dot-inner { background: var(--amber); }
.pri-medium .pri-dot-inner { background: var(--blue); }
.pri-low .pri-dot-inner { background: var(--ink-soft); }

.fab { position: fixed; bottom: 24px; right: 18px; background: var(--red); color: white; width: 54px; height: 54px; border-radius: 50%; border: none; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(178,58,46,0.4); cursor: pointer; }

.detail-view { min-height: 100vh; background: var(--paper); }
.detail-header { display: flex; align-items: center; justify-content: space-between; padding: 16px 18px; background: var(--steel-dark); color: var(--paper-card); }
.detail-header-title { font-family: 'Oswald', sans-serif; font-size: 16px; text-transform: uppercase; letter-spacing: 0.03em; margin: 0; }

.confirm-bar { display: flex; justify-content: space-between; align-items: center; background: #F5D9D5; padding: 10px 16px; font-size: 13px; gap: 8px; }
.confirm-bar > div { display: flex; gap: 8px; }

.form-body { padding: 18px; display: flex; flex-direction: column; gap: 16px; }

.photo-upload-inline { display: block; cursor: pointer; }
.photo-placeholder { height: 160px; background: var(--paper-card); border: 2px dashed var(--line); border-radius: 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--ink-soft); font-size: 13px; }
.photo-placeholder.static { height: 100px; font-size: 11px; }
.photo-preview { width: 100%; height: 160px; object-fit: cover; border-radius: 8px; }
.photo-pair { display: flex; gap: 10px; }
.photo-block { flex: 1; }
.photo-block-label { display: block; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-soft); margin-bottom: 5px; }
.photo-block .photo-preview { height: 100px; }

.photo-multi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.photo-thumb { position: relative; aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: var(--paper-card); border: 1px solid var(--line); }
.photo-thumb img { width: 100%; height: 100%; object-fit: cover; }
.photo-thumb-remove { position: absolute; top: 3px; right: 3px; background: rgba(35,38,43,0.75); color: white; border: none; width: 18px; height: 18px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.photo-thumb-add { aspect-ratio: 1; border-radius: 8px; border: 2px dashed var(--line); background: var(--paper-card); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: var(--ink-soft); font-size: 10.5px; cursor: pointer; }

.photo-gallery { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
.gallery-photo { width: 100px; height: 100px; object-fit: cover; border-radius: 8px; flex-shrink: 0; border: 1px solid var(--line); cursor: pointer; }
.photo-count { position: absolute; bottom: 4px; right: 4px; background: rgba(35,38,43,0.75); color: white; font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 10px; }
.photo-with-action { position: relative; }
.photo-with-action .photo-preview { cursor: pointer; }
.photo-retake-btn { position: absolute; bottom: 6px; right: 6px; width: 26px; height: 26px; border-radius: 50%; background: rgba(35,38,43,0.75); color: white; border: none; display: flex; align-items: center; justify-content: center; cursor: pointer; }

.overdue-ribbon { position: absolute; top: 50%; left: 50%; width: 150%; height: 22px; transform: translate(-50%, -50%) rotate(-12deg); display: flex; align-items: center; justify-content: center; background: repeating-linear-gradient(45deg, var(--red), var(--red) 10px, #7A251D 10px, #7A251D 20px); color: white; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 13px; letter-spacing: 0.15em; text-shadow: 0 1px 2px rgba(0,0,0,0.5); box-shadow: 0 2px 6px rgba(0,0,0,0.4); border-top: 1.5px solid rgba(255,255,255,0.5); border-bottom: 1.5px solid rgba(255,255,255,0.5); z-index: 3; pointer-events: none; }

.lightbox-backdrop { position: fixed; inset: 0; background: rgba(15,16,18,0.95); z-index: 1000; display: flex; align-items: center; justify-content: center; }
.lightbox-close { position: absolute; top: 16px; right: 16px; width: 38px; height: 38px; border-radius: 50%; background: rgba(255,255,255,0.12); color: white; border: none; display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 2; }
.lightbox-counter { position: absolute; top: 24px; left: 50%; transform: translateX(-50%); color: white; font-family: 'IBM Plex Mono', monospace; font-size: 12px; opacity: 0.8; z-index: 2; }
.lightbox-track { display: flex; width: 100%; height: 100%; overflow-x: auto; scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch; }
.lightbox-slide { width: 100%; height: 100%; flex-shrink: 0; scroll-snap-align: center; display: flex; align-items: center; justify-content: center; padding: 40px 20px; }
.lightbox-slide img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 4px; }

.field { display: flex; flex-direction: column; gap: 6px; }
.field label { font-size: 12px; font-weight: 600; color: var(--steel-dark); display: flex; align-items: center; gap: 4px; }
.field input, .field select, .field textarea { font-family: 'Inter', sans-serif; font-size: 14px; padding: 10px 12px; border-radius: 7px; border: 1px solid var(--line); background: var(--paper-card); color: var(--ink); }
.field textarea { resize: vertical; }
.mt-sm { margin-top: 6px; }

.priority-picker { display: flex; gap: 6px; flex-wrap: wrap; }
.pri-pick { flex: 1; padding: 8px 4px; font-size: 11.5px; font-weight: 600; border-radius: 6px; border: 1.5px solid var(--line); background: var(--paper-card); color: var(--ink-soft); cursor: pointer; }
.pri-pick.active.pri-urgent { border-color: var(--red); color: var(--red); background: #F5D9D5; }
.pri-pick.active.pri-high { border-color: var(--amber); color: var(--amber); background: #F3E4C8; }
.pri-pick.active.pri-medium { border-color: var(--blue); color: var(--blue); background: #DCE7ED; }
.pri-pick.active.pri-low { border-color: var(--ink-soft); color: var(--ink); background: #E4E2D9; }

.toggle-field { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; background: var(--paper-card); border-radius: 8px; padding: 12px; }
.toggle-label { display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; color: var(--steel-dark); }
.toggle-hint { font-size: 11px; color: var(--ink-soft); margin: 4px 0 0; line-height: 1.4; }
.switch { width: 42px; height: 24px; border-radius: 14px; border: none; background: var(--line); position: relative; cursor: pointer; flex-shrink: 0; transition: background .15s; }
.switch.on { background: var(--green); }
.switch:disabled { opacity: 0.5; cursor: not-allowed; }
.switch-knob { position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: white; transition: transform .15s; }
.switch.on .switch-knob { transform: translateX(18px); }
.permission-note { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--red); background: #F5D9D5; padding: 8px 10px; border-radius: 6px; margin: 0; }

.btn-primary { background: var(--steel-dark); color: white; border: none; padding: 12px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-primary.full { width: 100%; margin-top: 4px; }
.btn-secondary { background: transparent; border: 1.5px solid var(--line); color: var(--steel-dark); padding: 12px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }
.btn-secondary.full { width: 100%; }
.btn-danger { background: var(--red); color: white; border: none; padding: 8px 12px; border-radius: 6px; font-weight: 600; cursor: pointer; }
.btn-secondary.small, .btn-danger.small { padding: 6px 10px; font-size: 12px; }

.action-row { display: flex; gap: 10px; flex-wrap: wrap; }
.action-row button { flex: 1; min-width: 120px; }

.detail-top-row { display: flex; justify-content: space-between; align-items: center; }
.detail-title { font-family: 'Oswald', sans-serif; font-size: 20px; margin: 0; }
.detail-desc { font-size: 13.5px; color: var(--ink-soft); margin: 0; line-height: 1.5; }
.detail-facts { display: flex; flex-direction: column; gap: 6px; background: var(--paper-card); border-radius: 8px; padding: 10px 12px; }
.fact { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--steel-dark); }

.people-list { display: flex; flex-direction: column; gap: 4px; }
.person-row { display: flex; align-items: center; gap: 8px; padding: 8px 4px; border-bottom: 1px solid var(--line); }
.person-row.active { background: var(--paper-card); border-radius: 6px; }
.person-dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }
.person-name { flex: 1; font-size: 14px; font-weight: 500; cursor: pointer; }
.recycle-days { color: var(--ink-soft); font-weight: 400; font-size: 12px; }
.add-person-row { display: flex; gap: 8px; }
.add-person-row input { flex: 1; }
.add-person-row button { width: 44px; }
`;
