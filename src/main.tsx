import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { jsPDF } from "jspdf";
import { a4Layout } from "./layout";
import { deletePhoto, listPhotos, savePhoto, type Photo } from "./storage";
import { makeStrip, templates } from "./templates";
import "./style.css";

function message(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function PhotoImage({ photo, className }: { photo: Photo; className?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(photo.image);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo.image]);
  return url ? <img className={className} src={url} alt={`Photo from ${new Date(photo.createdAt).toLocaleString()}`} /> : null;
}

function imageData(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the photo."));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the photo."));
    reader.readAsDataURL(blob);
  });
}

function App() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const cameraRequest = useRef(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [pending, setPending] = useState(false);
  const [captured, setCaptured] = useState<Photo | null>(null);
  const [shots, setShots] = useState<Photo[]>([]);
  const [strip, setStrip] = useState<Photo | null>(null);
  const [templateId, setTemplateId] = useState<string>(templates[0].id);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [count, setCount] = useState(4);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = photos.find(photo => photo.id === selectedId);
  const template = templates.find(item => item.id === templateId)!;
  const layout = selected ? a4Layout(count, selected.width / selected.height) : null;

  function stopCamera() {
    cameraRequest.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCameraOn(false);
    setPending(false);
  }

  useEffect(() => {
    let active = true;
    listPhotos().then(items => { if (active) setPhotos(items); }).catch(err => { if (active) setError(`Could not load photos: ${message(err)}`); });
    return () => {
      active = false;
      cameraRequest.current++;
      stream.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  async function startCamera() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access requires HTTPS or localhost and a supported browser.");
      return;
    }
    const request = ++cameraRequest.current;
    setPending(true);
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (request !== cameraRequest.current) { next.getTracks().forEach(track => track.stop()); return; }
      if (!video.current) { next.getTracks().forEach(track => track.stop()); throw new Error("Camera preview is unavailable."); }
      stream.current = next;
      video.current.srcObject = next;
      await video.current.play();
      if (request === cameraRequest.current) setCameraOn(true);
    } catch (err) {
      if (request === cameraRequest.current) {
        stopCamera();
        setError(`Could not start the camera. Check camera permissions and whether another app is using it. ${message(err)}`);
      }
    } finally {
      if (request === cameraRequest.current) setPending(false);
    }
  }

  async function capture() {
    const current = video.current;
    if (!current?.videoWidth || !current.videoHeight) { setError("The camera is not ready yet."); return; }
    const canvas = document.createElement("canvas");
    canvas.width = current.videoWidth;
    canvas.height = current.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) { setError("Could not create the photo."); return; }
    context.drawImage(current, 0, 0);
    const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.95));
    if (!image) { setError("Could not create the photo. Please try again."); return; }
    setCaptured({ id: crypto.randomUUID(), createdAt: Date.now(), image, width: canvas.width, height: canvas.height });
    setError("");
  }

  async function usePhoto() {
    if (!captured) return;
    const next = [...shots, captured];
    if (next.length < 4) {
      setShots(next);
      setCaptured(null);
      return;
    }
    setBusy(true);
    try {
      setStrip(await makeStrip(template, next));
      setShots([]);
      setCaptured(null);
      stopCamera();
      setError("");
    } catch (err) {
      setError(`Could not create the photo strip: ${message(err)}`);
    } finally { setBusy(false); }
  }

  async function save() {
    if (!strip) return;
    setBusy(true);
    try {
      await savePhoto(strip);
      setPhotos(await listPhotos());
      setSelectedId(strip.id);
      setStrip(null);
      setError("");
    } catch (err) { setError(`Could not save the photo. Your browser may be out of storage. ${message(err)}`); }
    finally { setBusy(false); }
  }

  async function remove(photo: Photo) {
    if (!window.confirm("Delete this saved photo? This cannot be undone.")) return;
    setBusy(true);
    try {
      await deletePhoto(photo.id);
      setPhotos(previous => previous.filter(item => item.id !== photo.id));
      setSelectedId(previous => previous === photo.id ? null : previous);
      setError("");
    } catch (err) { setError(`Could not delete the photo: ${message(err)}`); }
    finally { setBusy(false); }
  }

  async function exportPdf() {
    if (!selected || !layout) return;
    setBusy(true);
    try {
      const data = await imageData(selected.image);
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      for (const position of layout.positions) pdf.addImage(data, "JPEG", position.x, position.y, layout.width, layout.height);
      pdf.save("paskong-paslit-a4.pdf");
      setError("");
    } catch (err) { setError(`Could not export the PDF: ${message(err)}`); }
    finally { setBusy(false); }
  }

  return <main className="shell">
    <header><span className="eyebrow">CAPTURE THE JOY</span><h1>Paskong Paslit <span>Photobooth</span></h1><p>Make a memory, save it here, and get it ready to print.</p></header>
    {error && <div role="alert" className="error">{error} <button className="text-button" onClick={() => setError("")}>Dismiss</button></div>}
    <div className="columns">
      <section className="card">
        <div className="section-title"><span>01</span><div><h2>Create a photo strip</h2><p>Choose a design and take four photos.</p></div></div>
        <label htmlFor="design">Photo strip design</label>
        <select id="design" value={templateId} disabled={shots.length > 0 || !!captured || !!strip || busy} onChange={event => setTemplateId(event.target.value)}>
          {templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <details className="design-preview"><summary>Preview selected design</summary><img src={`${import.meta.env.BASE_URL}templates/${template.id}.png`} alt={`${template.name} photo strip design`} /></details>
        {!strip && <p className="progress">Photo {shots.length + 1} of 4</p>}
        <div className="camera">
          <video ref={video} autoPlay playsInline muted hidden={!cameraOn || !!captured || !!strip} aria-label="Camera preview" />
          {strip ? <PhotoImage photo={strip} /> : captured ? <PhotoImage photo={captured} /> : !cameraOn && <div className="placeholder"><span aria-hidden="true">✦</span><p>Your camera preview appears here</p></div>}
        </div>
        <div className="actions">
          {strip ? <><button disabled={busy} onClick={() => { setStrip(null); setError(""); }}>Start over</button><button className="primary" disabled={busy} onClick={save}>Save strip</button></> :
            captured ? <><button disabled={busy} onClick={() => { setCaptured(null); setError(""); }}>Retake</button><button className="primary" disabled={busy} onClick={usePhoto}>{shots.length === 3 ? "Create strip" : "Use photo"}</button></> :
            cameraOn ? <><button onClick={stopCamera}>Stop camera</button><button className="primary" onClick={capture}>Take photo</button></> :
              <button className="primary" disabled={pending} onClick={startCamera}>{pending ? "Starting camera…" : "Start camera"}</button>}
        </div>
        {shots.length > 0 && !strip && <button className="text-button reset" disabled={busy} onClick={() => { setShots([]); setCaptured(null); stopCamera(); setError(""); }}>Discard photos and start over</button>}
        <p className="note">Photos are center-cropped to fit the design. You can retake each photo before continuing.</p>
      </section>
      <section className="card">
        <div className="section-title"><span>02</span><div><h2>Saved photos</h2><p>Select a memory for your print sheet.</p></div></div>
        {photos.length === 0 ? <div className="empty">Your saved photos will appear here.</div> :
          <div className="gallery">{photos.map(photo => <div className={`photo-card ${selectedId === photo.id ? "selected" : ""}`} key={photo.id}>
            <button className="thumbnail" onClick={() => setSelectedId(photo.id)} aria-pressed={selectedId === photo.id} aria-label={`Select photo from ${new Date(photo.createdAt).toLocaleString()}`}><PhotoImage photo={photo} /></button>
            <button className="delete" disabled={busy} onClick={() => remove(photo)}>Delete</button>
          </div>)}</div>}
        <p className="note">Saved only in this browser on this device. Clearing browser data or storage eviction can erase photos; download your PDF to keep a copy.</p>
      </section>
    </div>
    <section className="card print-section">
      <div className="section-title"><span>03</span><div><h2>Prepare your A4 sheet</h2><p>Repeat one saved photo on a page.</p></div></div>
      {selected && layout ? <div className="print-content">
        <div className="print-controls"><label htmlFor="count">Copies per page</label><select id="count" value={count} onChange={event => setCount(Number(event.target.value))}>{Array.from({ length: 16 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select>
          <p>Each photo: {layout.width.toFixed(1)} × {layout.height.toFixed(1)} mm</p>
          <button className="primary" disabled={busy} onClick={exportPdf}>Download A4 PDF</button>
          <p className="note">Print on A4 at 100% / actual size. Printer margins and settings may affect the result.</p>
        </div>
        <div className="paper" aria-label={`A4 preview, ${count} copies`}>{layout.positions.map((p, index) => <PhotoImage key={index} photo={selected} className="paper-photo" />).map((image, index) => <div key={index} className="paper-cell" style={{ left: `${layout.positions[index].x / 210 * 100}%`, top: `${layout.positions[index].y / 297 * 100}%`, width: `${layout.width / 210 * 100}%`, height: `${layout.height / 297 * 100}%` }}>{image}</div>)}</div>
      </div> : <div className="empty">Select a saved photo to preview your A4 sheet.</div>}
    </section>
  </main>;
}

createRoot(document.getElementById("root")!).render(<App />);
