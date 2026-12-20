import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { jsPDF } from "jspdf";
import { a4Layout } from "./layout";
import { deletePhoto, listPhotos, savePhoto, type Photo } from "./storage";
import { makeStrip, templates } from "./templates";
import { countdown } from "./countdown";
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
  const captureRun = useRef<AbortController | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [pending, setPending] = useState(false);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [shots, setShots] = useState<Photo[]>([]);
  const [strip, setStrip] = useState<Photo | null>(null);
  const [templateId, setTemplateId] = useState<string>(templates[0].id);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [count, setCount] = useState(4);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"design" | "capture" | "review" | "print" | "gallery">("design");
  const selected = photos.find(photo => photo.id === selectedId);
  const template = templates.find(item => item.id === templateId)!;
  const layout = selected ? a4Layout(count, selected.width / selected.height) : null;

  function stopCamera() {
    cameraRequest.current++;
    captureRun.current?.abort();
    captureRun.current = null;
    setSeconds(null);
    setRunning(false);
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
      captureRun.current?.abort();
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

  async function capture(): Promise<Photo> {
    const current = video.current;
    if (!current?.videoWidth || !current.videoHeight || current.readyState < 2 || !stream.current?.getVideoTracks().some(track => track.readyState === "live")) throw new Error("The camera is not ready or has disconnected.");
    const canvas = document.createElement("canvas");
    canvas.width = current.videoWidth;
    canvas.height = current.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create the photo.");
    context.drawImage(current, 0, 0);
    const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.95));
    if (!image) throw new Error("Could not create the photo. Please try again.");
    return { id: crypto.randomUUID(), createdAt: Date.now(), image, width: canvas.width, height: canvas.height };
  }

  async function takeTimedPhotos(retakeIndex?: number) {
    if (captureRun.current || !cameraOn) return;
    const controller = new AbortController();
    captureRun.current = controller;
    setRunning(true);
    setError("");
    let next = [...shots];
    try {
      const total = retakeIndex === undefined ? 4 - next.length : 1;
      for (let i = 0; i < total; i++) {
        await countdown(controller.signal, setSeconds);
        setSeconds(null);
        const photo = await capture();
        if (controller.signal.aborted) return;
        if (retakeIndex === undefined) next = [...next, photo];
        else next = next.map((existing, index) => index === retakeIndex ? photo : existing);
        setShots(next);
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(`Could not take the photo: ${message(err)}`);
    } finally {
      if (captureRun.current === controller) {
        captureRun.current = null;
        setSeconds(null);
        setRunning(false);
      }
    }
  }

  async function createStrip() {
    if (shots.length !== 4) return;
    setBusy(true);
    try {
      setStrip(await makeStrip(template, shots));
      setShots([]);
      stopCamera();
      setStep("review");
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
      setStep("print");
      setError("");
    } catch (err) { setError(`Could not save the photo. Your browser may be out of storage. ${message(err)}`); }
    finally { setBusy(false); }
  }

  function startOver() {
    if ((shots.length > 0 || running || strip) && !window.confirm("Discard your current photos and start over?")) return;
    stopCamera();
    setShots([]);
    setStrip(null);
    setError("");
    setStep("design");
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

  const stepIndex = step === "design" ? 0 : step === "capture" ? 1 : step === "review" ? 2 : 3;
  return <main className="shell">
    <header><span className="eyebrow">CAPTURE THE JOY</span><h1>Paskong Paslit <span>Photobooth</span></h1><p>Choose a design, take four photos, and print your memories.</p></header>
    <nav className="steps" aria-label="Photobooth progress">
      {["Choose", "Capture", "Review", "Print"].map((label, index) => <span key={label} aria-current={step !== "gallery" && stepIndex === index ? "step" : undefined} className={step !== "gallery" && index === stepIndex ? "active" : ""}><b>{index + 1}</b>{label}</span>)}
    </nav>
    {error && <div role="alert" className="error">{error} <button className="text-button" onClick={() => setError("")}>Dismiss</button></div>}
    {step === "design" && <section className="card">
      <div className="section-heading"><span className="eyebrow">STEP 1 OF 4</span><h2>Choose your design</h2><p>Pick your favorite photo strip to get started.</p></div>
      <div className="design-grid">{templates.map(item => <button key={item.id} className={`design-option ${templateId === item.id ? "chosen" : ""}`} onClick={() => setTemplateId(item.id)} aria-pressed={templateId === item.id}>
        <img src={`${import.meta.env.BASE_URL}templates/${item.id}.png`} alt="" /><span>{item.name}</span>
      </button>)}</div>
      <div className="actions"><button className="secondary" onClick={() => setStep("gallery")}>View saved strips</button><button className="primary" onClick={() => setStep("capture")}>Continue to camera</button></div>
    </section>}
    {step === "capture" && <section className="card narrow">
      <div className="section-heading"><span className="eyebrow">STEP 2 OF 4</span><h2>Take your photos</h2><p>{shots.length < 4 ? `Photo ${shots.length + 1} of 4` : "All four photos ready"} · {template.name}</p></div>
      <div className="camera">
        <video ref={video} autoPlay playsInline muted hidden={!cameraOn} aria-label="Camera preview" />
        {!cameraOn && <div className="placeholder"><span aria-hidden="true">✦</span><p>Start your camera to take a photo</p></div>}
        {seconds !== null && <div className="countdown" role="status" aria-live="polite" aria-label={`Taking photo in ${seconds} seconds`}>{seconds}</div>}
      </div>
      {shots.length > 0 && <div className="shot-grid" aria-label="Captured photos">{shots.map((photo, index) => <div key={index}><PhotoImage photo={photo} /><span>Photo {index + 1}</span>{shots.length === 4 && <button disabled={!cameraOn || running || busy} onClick={() => takeTimedPhotos(index)}>Retake</button>}</div>)}</div>}
      <div className="actions">
        {cameraOn ? <><button disabled={busy} onClick={stopCamera}>{running ? "Cancel and stop camera" : "Stop camera"}</button>{shots.length === 4 ? <button className="primary" disabled={running || busy} onClick={createStrip}>Create strip</button> : <button className="primary" disabled={running || busy} onClick={() => takeTimedPhotos()}>{running ? "Taking photos…" : shots.length ? "Continue photos" : "Start photo timer"}</button>}</> :
            <><button onClick={startOver}>Back to designs</button><button className="primary" disabled={pending} onClick={startCamera}>{pending ? "Starting camera…" : "Start camera"}</button></>}
      </div>
      {(cameraOn || shots.length > 0) && <button className="text-button reset" disabled={busy} onClick={startOver}>Discard and start over</button>}
      <p className="note">The camera takes four photos automatically, with a 3-second countdown before each. Retake any photo afterward. Photos are center-cropped to fit.</p>
    </section>}
    {step === "review" && strip && <section className="card narrow">
      <div className="section-heading"><span className="eyebrow">STEP 3 OF 4</span><h2>Love your strip?</h2><p>Save it here to prepare it for printing.</p></div>
      <div className="strip-preview"><PhotoImage photo={strip} /></div>
      <div className="actions"><button disabled={busy} onClick={startOver}>Start over</button><button className="primary" disabled={busy} onClick={save}>Save and continue</button></div>
      <p className="note">Saved strips stay in this browser on this device. Clearing browser data or storage eviction can erase them.</p>
    </section>}
    {step === "gallery" && <section className="card">
      <div className="section-heading"><span className="eyebrow">YOUR MEMORIES</span><h2>Saved strips</h2><p>Choose a strip to prepare an A4 sheet.</p></div>
      {photos.length === 0 ? <div className="empty">No saved strips yet. Create one to get started.</div> :
        <div className="gallery">{photos.map(photo => <div className="photo-card" key={photo.id}>
          <button className="thumbnail" onClick={() => { setSelectedId(photo.id); setStep("print"); }} aria-label={`Print strip from ${new Date(photo.createdAt).toLocaleString()}`}><PhotoImage photo={photo} /><span>Choose strip</span></button>
          <button className="delete" disabled={busy} onClick={() => remove(photo)}>Delete</button>
        </div>)}</div>}
      <p className="note">Saved only in this browser on this device. Clearing browser data or storage eviction can erase strips.</p>
      <div className="actions"><button onClick={() => setStep(selected ? "print" : "design")}>Back</button><button className="primary" onClick={() => setStep("design")}>Create a new strip</button></div>
    </section>}
    {step === "print" && selected && layout && <section className="card">
      <div className="section-heading"><span className="eyebrow">STEP 4 OF 4</span><h2>Print your memories</h2><p>Choose how many copies you want on your A4 sheet.</p></div>
      <div className="print-content">
        <div className="print-controls"><label htmlFor="count">Copies per page</label><select id="count" value={count} onChange={event => setCount(Number(event.target.value))}>{Array.from({ length: 16 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select>
          <p>Each strip: {layout.width.toFixed(1)} × {layout.height.toFixed(1)} mm</p>
          <button className="primary" disabled={busy} onClick={exportPdf}>Download A4 PDF</button>
          <p className="note">Print on A4 at 100% / actual size. Printer margins and settings may affect the result.</p>
          <p className="note">Your strip is saved in this browser on this device. Browser data clearing or eviction can erase it.</p>
        </div>
        <div className="paper" aria-label={`A4 preview, ${count} copies`}>{layout.positions.map((position, index) => <div key={index} className="paper-cell" style={{ left: `${position.x / 210 * 100}%`, top: `${position.y / 297 * 100}%`, width: `${layout.width / 210 * 100}%`, height: `${layout.height / 297 * 100}%` }}><PhotoImage photo={selected} className="paper-photo" /></div>)}</div>
      </div>
      <div className="actions"><button onClick={() => setStep("gallery")}>View saved strips</button><button onClick={() => setStep("design")}>Create a new strip</button></div>
    </section>}
  </main>;
}

createRoot(document.getElementById("root")!).render(<App />);
