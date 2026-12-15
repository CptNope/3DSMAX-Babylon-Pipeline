"""Run from 3ds Max 2027.3 via Scripting > Run Script. No startup or scene changes."""
from pathlib import Path
import runpy, builtins, hashlib, json, os, tempfile, traceback
from pymxs import runtime as rt
from PySide6 import QtWidgets as W, QtCore
import qtmax

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "incoming"
ID = rt.Name("MaxLinkLocalSave")

def scene_id():
    return os.path.normcase(os.path.normpath(str(rt.maxFilePath)+str(rt.maxFileName))) if rt.maxFileName else ""

review_tools=runpy.run_path(str(Path(__file__).with_name("material_review.py")))

def diagnostics(selected):
    nodes=list(rt.selection if selected else rt.objects)
    return review_tools["scan"](rt,nodes)

def send(selected=False,prompt=False):
    sources,issues=diagnostics(selected)
    choices=[c for c in rt.exporterPlugin.classes if "gltf" in str(c).lower()]
    khr=[c for c in choices if "khr" in str(c).lower()]
    if not khr:
        raise RuntimeError("Khronos exporter was not identified. Found "+str(choices)+". Use File > Export > Khronos glTF and save a GLB into incoming.")
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        stage=Path(temp)
        path=stage/"MaxLink.glb"
        args=() if prompt else (rt.Name("noPrompt"),)
        ok=rt.exportFile(str(path),*args,using=khr[0],selectedOnly=selected)
        if not ok: raise RuntimeError("Export canceled or unavailable. Try Export with options.")
        found=list(stage.glob("*.glb"))
        if len(found)!=1: raise RuntimeError("Use Export with options and choose GLB binary.")
        data=found[0]
        doc=review_tools["glb_header"](data)
        issues=review_tools["compare"](sources,doc)+issues
        digest=hashlib.sha256()
        with data.open('rb') as f:
            for piece in iter(lambda:f.read(1048576),b""): digest.update(piece)
        meta=dict(title=Path(str(rt.maxFileName)).stem or "Untitled",sha256=digest.hexdigest(),
                  origin="3ds Max",scope="Selection" if selected else "Scene",warnings=issues)
        note=stage/"report.json"
        note.write_text(json.dumps(meta),encoding="utf-8")
        os.replace(note,OUT/"MaxLink.json")
        os.replace(data,OUT/"MaxLink.glb")
        return f"Sent {meta['title']} to the local folder. {len(issues)} review notes."

class Panel(W.QDialog):
    def __init__(self):
        super().__init__(qtmax.GetQMaxMainWindow())
        self.setWindowTitle("MaxLink   /   Babylon.js")
        self.resize(365,320)
        layout=W.QVBoxLayout(self)
        layout.addWidget(W.QLabel("Khronos glTF  •  Local preview"))
        self.selection=W.QCheckBox("Selected objects only (manual export)")
        self.auto=W.QCheckBox("Sync full scene on save")
        layout.addWidget(self.selection)
        layout.addWidget(self.auto)
        self.bound=""
        self.busy=False
        self.timer=QtCore.QTimer(self)
        self.timer.setSingleShot(True)
        self.timer.timeout.connect(self.on_timer)
        self.auto.toggled.connect(self.toggle)
        self.selection.toggled.connect(lambda enabled:self.auto.setEnabled(not enabled))
        for label,fn in [("Review materials and proxies",self.review),("Export with options…",lambda:self.run(True)),("Sync now",lambda:self.run(False)),("Open incoming folder",self.open_folder)]:
            btn=W.QPushButton(label)
            btn.clicked.connect(fn)
            layout.addWidget(btn)
        self.note=W.QPlainTextEdit()
        self.note.setReadOnly(True)
        layout.addWidget(self.note)
        self.note.setPlainText("Start Preview.cmd first. Choose GLB with embedded images and no compression. Exports run on the Max UI thread.")
    def open_folder(self):
        OUT.mkdir(exist_ok=True)
        os.startfile(str(OUT))
    def review(self):
        try:
            sources,issues=diagnostics(self.selection.isChecked())
            summary=f"{len(sources)} VRayMtl materials to compare on export."
            self.note.setPlainText("\n".join([summary]+issues))
        except Exception as e: self.note.setPlainText(str(e))
    def toggle(self,enabled):
        self.timer.stop()
        rt.callbacks.removeScripts(id=ID)
        self.selection.setEnabled(not enabled)
        self.bound=""
        if enabled:
            self.bound=scene_id()
            if not self.bound:
                self.auto.setChecked(False)
                self.note.setPlainText("Save this scene once before enabling sync.")
                return
            try:
                rt.callbacks.addScript(rt.Name("filePostSave"),self.after_save,id=ID)
                for event in ("filePreOpen","systemPreReset","systemPreNew"):
                    rt.callbacks.addScript(rt.Name(event),self.disarm,id=ID)
                self.note.setPlainText("Watching saves of "+str(rt.maxFileName))
            except Exception as e:
                self.auto.setChecked(False)
                self.note.setPlainText("Could not register save callback. "+str(e))
    def disarm(self,*args):
        self.timer.stop()
        self.bound=""
        QtCore.QTimer.singleShot(0,lambda:self.auto.setChecked(False))
    def after_save(self,*args):
        saved=os.path.normcase(os.path.normpath(str(rt.callbacks.notificationParam())))
        if self.bound and saved==self.bound and not self.busy: self.timer.start(750)
        elif self.bound and scene_id()!=self.bound: self.disarm()
    def on_timer(self):
        if self.isVisible() and self.bound and self.bound==scene_id() and self.auto.isChecked(): self.run(False)
    def run(self,prompt):
        if self.busy: return
        self.timer.stop()
        self.busy=True
        try: self.note.setPlainText(send(self.selection.isChecked(),prompt))
        except Exception as e:
            traceback.print_exc()
            self.note.setPlainText(str(e))
        finally: self.busy=False
    def closeEvent(self,event):
        self.toggle(False)
        super().closeEvent(event)

if getattr(builtins,"_maxlink_panel",None) is not None:
    try: builtins._maxlink_panel.close()
    except RuntimeError: pass
builtins._maxlink_panel=Panel()
builtins._maxlink_panel.show()
