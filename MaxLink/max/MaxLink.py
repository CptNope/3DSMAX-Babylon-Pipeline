"""Run from 3ds Max 2027.3 via Scripting > Run Script. No startup or scene changes."""
from pathlib import Path
import runpy, builtins, hashlib, json, os, tempfile, traceback, time, uuid
from pymxs import runtime as rt
from PySide6 import QtWidgets as W, QtCore
import qtmax

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "incoming"
ID = rt.Name("MaxLinkLocalSave")

def scene_id():
    return os.path.normcase(os.path.normpath(str(rt.maxFilePath)+str(rt.maxFileName))) if rt.maxFileName else ""

review_tools=runpy.run_path(str(Path(__file__).with_name("material_review.py")))
production=runpy.run_path(str(Path(__file__).with_name("production.py")))
surface_tools=runpy.run_path(str(Path(__file__).with_name("surface_bake.py")))
BakeCache=runpy.run_path(str(Path(__file__).with_name("bake_cache.py")))["BakeCache"]
AssetLibrary=runpy.run_path(str(Path(__file__).with_name("web_assets.py")))["AssetLibrary"]
tracking=runpy.run_path(str(ROOT/"revisions.py"))

def diagnostics(selected):
    nodes=list(rt.selection if selected else rt.objects)
    return review_tools["scan"](rt,nodes)

def send(selected=False,prompt=False,optimize=False,convert=False,sky=False,bakes=None,recover=False,transmission=False,plan=None,reuse=True,quest=False,lod=False,catalog=False):
    started=time.perf_counter()
    sources,issues=diagnostics(selected)
    choices=[c for c in rt.exporterPlugin.classes if "gltf" in str(c).lower()]
    khr=[c for c in choices if "khr" in str(c).lower()]
    if not khr:
        raise RuntimeError("Khronos exporter was not identified. Found "+str(choices)+". Use File > Export > Khronos glTF and save a GLB into incoming.")
    OUT.mkdir(exist_ok=True)
    (ROOT/"state").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT/"state") as temp:
        stage=Path(temp)
        path=stage/"MaxLink.glb"
        args=() if prompt else (rt.Name("noPrompt"),)
        ok=rt.exportFile(str(path),*args,using=khr[0],selectedOnly=selected)
        if not ok: raise RuntimeError("Export canceled or unavailable. Try Export with options.")
        found=list(stage.glob("*.glb"))
        if len(found)!=1: raise RuntimeError("Use Export with options and choose GLB binary.")
        data=found[0]
        recover=convert and recover
        transmission=convert and transmission
        cache=BakeCache(ROOT,scene_id())
        surface=None
        if plan:
            manifest=plan(data,cache)
            if manifest is False: return None
            surface=cache.assemble(data,manifest)
            if not surface: return None
        elif reuse and cache.records and not bakes:
            scope=list(rt.selection if selected else rt.objects)
            cache.split(rt,data,scope,tracking,[],allow_files=convert and recover)
            surface=cache.assemble(data)
            if surface or cache.stale: convert=True
        if cache.stale:
            issues=[name+" • cached finish changed or unavailable. Plan surface bakes again." for name in cache.stale]+issues
        assets=None
        if scene_id():
            library=AssetLibrary(ROOT,scene_id())
            if library.items or library.planting.exists():
                nodes=list(rt.selection if selected else rt.objects)
                source_doc=review_tools["glb_header"](data)
                matches=tracking["source_nodes"](nodes,source_doc)
                meshes={n.get("name") for n in source_doc["nodes"] if "mesh" in n}
                assets=library.manifest(nodes,{k:v for k,v in matches.items() if k in meshes},stage,selected)
        stats=None
        if optimize or convert or sky or bakes or surface or quest or lod or cache.stale or assets:
            raw=data
            data,stats=production["process_export"](rt,ROOT,raw,selected,convert,sky,bakes,recover,transmission,surface,quest,lod,assets,catalog)
            if surface or cache.stale: stats["bakeCache"]=cache.report()
            issues=stats["warnings"]+issues
            os.replace(raw,ROOT/"state"/"latest-raw.glb")
        doc=review_tools["glb_header"](data)
        issues=review_tools["compare"](sources,doc,(stats or {}).get("surfaceBakes",[]))+issues
        digest=hashlib.sha256()
        with data.open('rb') as f:
            for piece in iter(lambda:f.read(1048576),b""): digest.update(piece)
        meta=dict(title=Path(str(rt.maxFileName)).stem or "Untitled",sha256=digest.hexdigest(),
                  origin="3ds Max",scope="Selection" if selected else "Scene",warnings=issues)
        meta["objects"]=tracking["source_nodes"](list(rt.selection if selected else rt.objects),doc)
        # Unsaved scenes have no durable identity. Never share the empty path's digest.
        meta["project"]=hashlib.sha256(scene_id().encode("utf-8")).hexdigest() if scene_id() else uuid.uuid4().hex
        meta["exportMs"]=round(1000*(time.perf_counter()-started),1)
        if stats: meta["processing"]={k:v for k,v in stats.items() if k!="warnings"}
        note=stage/"report.json"
        note.write_text(json.dumps(meta),encoding="utf-8")
        os.replace(note,OUT/"MaxLink.json")
        data_size=data.stat().st_size/1048576
        os.replace(data,OUT/"MaxLink.glb")
        message=f"Sent {meta['title']} to the local folder. {len(issues)} review notes."
        message+=f"\n{len(meta['objects'])} matched nodes. {meta['exportMs']/1000:.2f} s. {data_size:.1f} MB."
        if stats:
            message+=f"\nPositions {stats['before']['positionRows']} → {stats['after']['positionRows']}. Converted {stats['converted']}. Maps added {stats.get('mapsAdded',0)}. Complete maps {stats['completeMaps']}. Sky vertices {stats['skyVertices']}."
        if stats and stats.get("materials"):
            matches=[row["catalog"] for row in stats["materials"] if row.get("catalog")]
            message+=f"\nCatalog • {len(matches)} suggested, {sum(bool(m.get('embedded')) for m in matches)} embedded."
        if stats and stats.get("assets"):
            assets=stats["assets"]
            message+=f"\nWeb assets • {assets['replaced']} replaced, {assets['placed']} placed."
        if stats and stats.get("geometry"):
            geo=stats["geometry"]
            message+=f"\nPlaced triangles {geo['original']:,} → {geo['near']:,} near / {geo['far']:,} far. {geo['levels']} adaptive objects."
        if stats and stats.get("gpu"):
            mem=stats["gpu"]
            message+=f"\nEstimated textures {mem['textures']/1048576:.1f} MiB. Geometry {mem['geometry']/1048576:.1f} MiB. Reduced {mem['resized']} images."
            if mem["overBudget"]: message+=" Texture target exceeded."
        if surface or cache.stale:
            message+=f"\nBakes • {len(cache.reused)} reused, {cache.rendered} rendered, {len(cache.stale)} need review."
            if plan and manifest: message+="\n"+str(manifest)
            try: cache.commit()
            except OSError: message+="\nPreview sent. Could not save the bake index."
        return message

class Panel(W.QDialog):
    def __init__(self):
        super().__init__(qtmax.GetQMaxMainWindow())
        self.setWindowTitle("MaxLink   /   Babylon.js")
        self.resize(510,730)
        layout=W.QVBoxLayout(self)
        self.tools=W.QToolBar("MaxLink sync",self)
        layout.addWidget(self.tools)
        self.tools.addAction("Sync now",lambda:self.run(False))
        self.tools.addAction("Export with options…",lambda:self.run(True))
        self.tools.addSeparator()
        self.tools.addAction("Preview",lambda:os.startfile("http://127.0.0.1:8765/"))
        self.tools.addAction("Incoming",self.open_folder)
        self.tools.addAction("Web assets…",self.web_assets)
        self.selection=W.QCheckBox("Selected objects only (manual export)")
        self.auto=W.QCheckBox("Sync full scene on save")
        layout.addWidget(self.selection)
        layout.addWidget(self.auto)
        self.edits=W.QCheckBox("Also sync after edits settle (experimental)")
        self.edits.setEnabled(False)
        self.events=None
        self.edits.toggled.connect(self.watch_edits)
        layout.addWidget(self.edits)
        self.optimize=W.QCheckBox("Optimize static geometry")
        self.convert=W.QCheckBox("Translate V-Ray materials + optimize")
        self.catalog=W.QCheckBox("Fill untextured V-Ray finishes from CC0 catalog")
        self.catalog.setToolTip("Embed clear matches in the web copy. Existing maps and bake exports are preserved. Review suggestions in Assets → Materials.")
        self.recover=W.QCheckBox("Recover missing maps from local PNG/JPEG files")
        self.recover.setToolTip("Read direct bitmap files referenced by this scene and embed recovered channels. Use only with trusted scenes.")
        self.transmission=W.QCheckBox("Use transmission glass (higher GPU cost)")
        for setting in (self.recover,self.transmission,self.catalog):
            setting.setEnabled(False)
            self.convert.toggled.connect(setting.setEnabled)
        self.sky=W.QCheckBox("Bake sky visibility + optimize")
        for check in (self.optimize,self.convert,self.catalog,self.recover,self.transmission,self.sky): layout.addWidget(check)
        self.lod=W.QCheckBox("Adaptive geometry for furniture and planting")
        self.lod.setToolTip("Use LOD_ for custom objects and Detail_ for small decorations. Quest also simplifies eligible close geometry.")
        layout.addWidget(self.lod)
        self.quest=W.QCheckBox("Optimize textures for Quest (1K, 96 MiB target)")
        self.reuse=W.QCheckBox("Reuse verified surface bakes on sync")
        self.reuse.setChecked(True)
        self.reuse.setToolTip("Clear to bypass cached maps on sync or force a fresh render of the planned targets.")
        layout.addWidget(self.quest)
        layout.addWidget(self.reuse)
        row=W.QHBoxLayout()
        self.bake_size=W.QComboBox()
        self.bake_size.addItems(["512 px","1024 px","2048 px"])
        self.bake_size.setCurrentIndex(1)
        self.encoding=W.QComboBox()
        self.encoding.addItems(["Raw data","sRGB data","Gamma 2.2 data"])
        self.encoding.setToolTip("Encoding of glossiness and metalness PNG files written by V-Ray.")
        plan=W.QPushButton("Plan surface bakes…")
        plan.clicked.connect(self.plan_bakes)
        for widget in (plan,self.bake_size,self.encoding): row.addWidget(widget)
        layout.addLayout(row)
        bake=W.QPushButton("Bake selected V-Ray complete maps and sync…")
        bake.clicked.connect(self.bake)
        layout.addWidget(bake)
        self.bound=""
        self.busy=False
        self.timer=QtCore.QTimer(self)
        self.timer.setSingleShot(True)
        self.timer.timeout.connect(self.on_timer)
        self.auto.toggled.connect(self.toggle)
        self.selection.toggled.connect(lambda enabled:self.auto.setEnabled(not enabled))
        review=W.QPushButton("Review materials and proxies")
        review.clicked.connect(self.review)
        layout.addWidget(review)
        self.note=W.QPlainTextEdit()
        self.note.setReadOnly(True)
        layout.addWidget(self.note)
        self.note.setPlainText("Start Preview.cmd first. Choose GLB with embedded images and no compression. Exports run on the Max UI thread.")
    def open_folder(self):
        OUT.mkdir(exist_ok=True)
        os.startfile(str(OUT))
    def web_assets(self):
        if self.busy:return
        try:
            library=AssetLibrary(ROOT,scene_id())
            selection=list(rt.selection)
            dialog=W.QDialog(self)
            dialog.setWindowTitle("Web assets")
            form=W.QFormLayout(dialog)
            form.addRow(W.QLabel(f"{len(selection)} selected   •   {len(library.items)} project assignments"))
            choices=W.QComboBox()
            for title,code in (("Italian cypress","cypress"),("Garden shrub","shrub"),
                               ("Upholstered armchair","armchair"),("Slatted bench","bench"),
                               ("Vintage sofa","sofa"),("Dining chair","dining"),("Coffee table","coffee"),
                               ("Potted plant","planter"),("Tall shrub","hedge"),("Low shrub","bush"),
                               ("Dome lamp","lamp"),("Fluted vase","vase"),("Bound books","books"),
                               ("Citrus bowl","bowl"),("Local GLB…","file")):
                choices.addItem(title,code)
            fit=W.QComboBox()
            for title,code in (("Match height","height"),("Fit inside","contain"),("Match all dimensions","bounds")):
                fit.addItem(title,code)
            yaw=W.QDoubleSpinBox()
            yaw.setRange(-360,360)
            yaw.setSuffix("°")
            scale=W.QDoubleSpinBox()
            scale.setRange(.01,100)
            scale.setValue(1)
            scale.setSuffix(" ×")
            if len(selection)==1:
                record=library.items.get(str(int(selection[0].inode.handle)))
                if record:
                    idx=choices.findData(record["asset"])
                    if idx<0:
                        choices.addItem("Current local GLB",record["asset"])
                        idx=choices.count()-1
                    choices.setCurrentIndex(idx)
                    fit.setCurrentIndex(fit.findData(record["fit"]))
                    yaw.setValue(record["yaw"])
                    scale.setValue(record["scale"])
            form.addRow("Replacement",choices)
            form.addRow("Fit",fit)
            form.addRow("Turn",yaw)
            form.addRow("Scale",scale)
            form.addRow(W.QLabel("Changes apply to the next sync. The Max scene stays intact."))
            actions=W.QHBoxLayout()
            for label,value in (("Assign selected",1),("Restore selected",2),("Planting folder",3),("Cancel",0)):
                button=W.QPushButton(label)
                button.setEnabled(bool(selection) or value in (0,3))
                button.clicked.connect(lambda checked=False,v=value:dialog.done(v))
                actions.addWidget(button)
            form.addRow(actions)
            result=dialog.exec()
            if result==3:
                os.startfile(str(library.open_planting().parent))
                self.note.setPlainText("Edit planting.json for additional site objects, then use Sync now.")
                return
            if result not in (1,2):return
            choice=choices.currentData() if result==1 else None
            if choice=="file":
                file,_=W.QFileDialog.getOpenFileName(self,"Choose a static web model","","Binary glTF (*.glb)")
                if not file:return
                choice=library.import_file(file)
            library.assign(selection,choice,fit.currentData(),yaw.value(),scale.value())
            self.note.setPlainText(f"Updated {len(selection)} web assignments. Use Sync now to preview.")
        except Exception as e:self.note.setPlainText(str(e))
    def plan_bakes(self):
        if self.busy: return
        if self.auto.isChecked() or self.selection.isChecked():
            self.note.setPlainText("Turn off automatic sync and selection-only export. Select bake targets in Max or clear the selection to scan the scene.")
            return
        self.busy=True
        try:
            if not (ROOT/"node_modules"/"sharp").is_dir():
                raise RuntimeError("Run Enable Processing.cmd before planning surface bakes.")
            nodes=list(rt.selection)
            scope="selection" if nodes else "scene"
            if not nodes: nodes=list(rt.objects)
            profiles=production["profile"](rt,nodes)
            size=(512,1024,2048)[self.bake_size.currentIndex()]
            encoding=("raw","srgb","gamma22")[self.encoding.currentIndex()]
            jobs,notes=surface_tools["candidates"](rt,nodes,profiles,size,encoding)
            if not jobs:
                self.note.setPlainText("No automatic surface bakes needed or supported.\n"+
                                       surface_tools["describe"]([],notes))
                return
            def confirm(source,cache):
                checked=surface_tools["preflight"](ROOT,source,jobs)
                ready=checked["ready"]
                notes.extend(s["node"]+" • "+s["reason"] for s in checked["skipped"])
                missing=cache.split(rt,source,list(rt.objects),tracking,ready,
                    reuse=self.reuse.isChecked(),allow_files=self.convert.isChecked() and self.recover.isChecked(),
                    excluded={s["node"] for s in checked["skipped"]})
                notes.extend(cache.notes)
                notes.extend(name+" • reuse verified maps" for name in cache.reused)
                notes.extend(name+" • stale, plan again" for name in cache.stale)
                summary=f"{len(cache.reused)} reused • "+surface_tools["describe"](missing,notes)
                self.note.setPlainText(summary)
                if not ready: return False
                dialog=W.QMessageBox(self)
                dialog.setWindowTitle("V-Ray surface bake")
                action=f"Render changed finishes in the {scope} at {size} px" if missing else "Reuse existing bakes"
                dialog.setText(action+" and sync the full scene?\n"+summary.splitlines()[0])
                dialog.setInformativeText("Show Details lists targets and exclusions. This runs material translation. Use a scene copy, as baking may mark it modified. Verified bakes can be reused on later syncs.")
                dialog.setDetailedText(summary)
                dialog.setStandardButtons(W.QMessageBox.Yes|W.QMessageBox.No)
                dialog.setDefaultButton(W.QMessageBox.No)
                if dialog.exec()!=W.QMessageBox.Yes: return False
                if not missing: return None
                return surface_tools["render"](rt,ROOT,source,nodes,dict(checked,ready=missing))
            result=send(convert=True,plan=confirm,sky=self.sky.isChecked(),quest=self.quest.isChecked(),lod=self.lod.isChecked(),
                        recover=self.convert.isChecked() and self.recover.isChecked(),
                        transmission=self.convert.isChecked() and self.transmission.isChecked())
            if result: self.note.setPlainText(result+"\n"+self.note.toPlainText())
        except Exception as e:
            traceback.print_exc()
            self.note.setPlainText(str(e))
        finally: self.busy=False
    def bake(self):
        if self.busy: return
        if self.auto.isChecked() or self.selection.isChecked():
            self.note.setPlainText("Turn off automatic sync and selection-only export before baking.")
            return
        confirm=W.QMessageBox.question(self,"Bake selected geometry",
            "Use a scene copy with clear UV channel 1. Render 1024 px V-Ray complete maps for the selection, then export the entire scene? This can take time and may mark the scene modified.",
            W.QMessageBox.Yes|W.QMessageBox.No,W.QMessageBox.No)
        if confirm!=W.QMessageBox.Yes: return
        self.busy=True
        manifest=None
        try:
            manifest=production["bake_selection"](rt,ROOT)
            result=send(convert=self.convert.isChecked(),sky=self.sky.isChecked(),bakes=manifest,quest=self.quest.isChecked(),lod=self.lod.isChecked(),
                        recover=self.recover.isChecked(),transmission=self.transmission.isChecked())
            self.note.setPlainText(result+"\n"+str(manifest))
        except Exception as e:
            traceback.print_exc()
            self.note.setPlainText(str(e)+("\n"+str(manifest) if manifest else ""))
        finally: self.busy=False
    def review(self):
        try:
            sources,issues=diagnostics(self.selection.isChecked())
            summary=f"{len(sources)} VRayMtl materials to compare on export."
            self.note.setPlainText("\n".join([summary]+issues))
        except Exception as e: self.note.setPlainText(str(e))
    def watch_edits(self,enabled):
        self.timer.stop()
        if self.events is not None:
            self.events.enabled=False
            self.events=None
        if not enabled or not self.bound:return
        try:
            self.events=rt.NodeEventCallback(mouseUp=True,delay=500,all=self.node_event)
            self.note.setPlainText("Watching saves and edits. Full exports run on the Max UI thread.")
        except Exception as err:
            self.edits.setChecked(False)
            self.note.setPlainText("Edit notifications unavailable. Save sync remains active. "+str(err))
    def node_event(self,event,*args):
        if not self.bound or self.busy or not self.edits.isChecked():return
        if tracking["edit_event"](event):self.timer.start(1500)
    def toggle(self,enabled):
        self.timer.stop()
        self.edits.setChecked(False)
        self.edits.setEnabled(False)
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
                self.edits.setEnabled(True)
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
        if self.events is not None:self.events.enabled=False
        try: self.note.setPlainText(send(self.selection.isChecked(),prompt,self.optimize.isChecked(),
                                         self.convert.isChecked(),self.sky.isChecked(),recover=self.recover.isChecked(),
                                         transmission=self.transmission.isChecked(),reuse=self.reuse.isChecked(),
                                         quest=self.quest.isChecked(),lod=self.lod.isChecked(),catalog=self.convert.isChecked() and self.catalog.isChecked()))
        except Exception as e:
            traceback.print_exc()
            self.note.setPlainText(str(e))
        finally:
            self.busy=False
            if self.events is not None:self.events.enabled=True
    def closeEvent(self,event):
        self.toggle(False)
        super().closeEvent(event)

if getattr(builtins,"_maxlink_panel",None) is not None:
    try: builtins._maxlink_panel.close()
    except RuntimeError: pass
builtins._maxlink_panel=Panel()
builtins._maxlink_panel.show()
