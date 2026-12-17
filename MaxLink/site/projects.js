"use strict";
// The hosted examples form one collection. Standalone client exports have
// no project menu. Optional local destinations belong to the preview server.
(()=>{
    const localId=document.currentScript.dataset.local;
    const loopback=["127.0.0.1","localhost"].includes(location.hostname);
    const root="https://cptnope.github.io/3DSMAX-Babylon-Pipeline/";
    const demos=[
        ["blueprint","Blueprint House","Max layout · 13 views","blueprint/tour/"],
        ["courtyard","Courtyard House","Desktop demo · materials and revisions","./?project=courtyard"],
        ["quest","Courtyard House · Quest","Lighter geometry for headsets and phones","quest/"],
        ["garden","Garden study","Place furniture, plants and materials","garden/"]
    ];
    const el=(tag,text)=>{
        const node=document.createElement(tag);
        if(text)node.textContent=text;
        return node;
    };
    function mount(id,local){
        const bases={courtyard:"./",quest:"../",garden:"../",blueprint:"../../"};
        const base=Object.hasOwn(bases,id)?new URL(bases[id],location.href):new URL(root);
        const here=local.find(item=>item.id===id);
        if(here?.views)$("title").textContent=here.label;
        else if(id==="blueprint")$("title").textContent="Blueprint House";
        const button=el("button","Projects");
        button.id="projectSwitch";button.type="button";button.setAttribute("aria-haspopup","dialog");
        const dialog=el("dialog");dialog.id="projectMenu";dialog.setAttribute("aria-labelledby","projectHeading");
        const head=el("div"),title=el("h2","Switch project"),close=el("button","Close");
        title.id="projectHeading";head.append(title,close);dialog.append(head);
        close.onclick=()=>dialog.close();
        document.body.append(dialog);
        $("firmLabel").before(button);
        const overview=new URL("overview/",base);
        const brand=document.querySelector("header strong");
        if(brand){
            const home=el("a");
            home.href=overview.href;
            home.id="overviewLink";
            home.title="MaxLink overview";
            home.setAttribute("aria-label","MaxLink overview");
            if(local.length){home.target="_blank";home.rel="noopener noreferrer";}
            home.append(...brand.childNodes);
            brand.append(home);
        }
        const files=el("button","Save / load project");
        files.id="menuFiles";
        files.onclick=()=>{dialog.close();workspace.open();};
        dialog.append(files);
        const author=el("button","Open full-screen editor");
        author.id="menuEditor";
        author.onclick=()=>{dialog.close();editor.open();};
        dialog.append(author);
        const links=[];
        function row(key,label,note,url,views){
            const a=el("a");
            a.dataset.project=key;
            a.append(el("b",label),el("span",note));
            if(id===key){
                a.setAttribute("aria-current","page");button.title="Projects · "+label;
                a.append(el("em","Current"));
            }else{
                a.href=url;
                if(url.origin!==location.origin&&url.protocol==="https:"){
                    a.target="_blank";a.rel="noopener noreferrer";
                }
                if(views&&here?.views)links.push({a,url,views});
            }
            dialog.append(a);
        }
        if(local.length){
            dialog.append(el("h3","On this computer"));
            for(const {id,label,note,url,views} of local){
                let dest;
                try{dest=new URL(url,location.href);}catch{continue;}
                if(dest.protocol!=="http:"||!["localhost","127.0.0.1"].includes(dest.hostname))continue;
                row(id,label,note,dest,views);
            }
        }
        dialog.append(el("h3",local.length?"Public examples · new tab":"Public examples"));
        for(const [key,label,note,path] of demos)row(key,label,note,new URL(path,base));
        row("overview","MaxLink overview","Workflow, review tools and future ideas",overview);
        button.onclick=()=>{
            // Match named rooms across independently modelled editions.
            // Never send poses, pins, project paths or review parameters.
            const selected=$("shots").value;
            const room=here?.views?.[selected];
            for(const {a,url,views} of links){
                const i=room?views.indexOf(room):-1;
                a.href=url.href+(i>=0?"#view="+i:"");
            }
            dialog.showModal();
        };
    }
    async function start(){
        const id=localId||current.showcase||(!current.static?"live":null);
        if(!id)return;
        const local=[];
        if(loopback&&(localId||!current.static)){
            try{
                const response=await fetch("/local-projects.json",{cache:"no-store"});
                const list=await response.json();
                if(Array.isArray(list))local.push(...list);
            }catch{ /* Public examples still work without a local catalog. */ }
        }
        if(id==="live"&&!local.length)local.push({id,label:"Live preview",note:"Watching the incoming folder",url:location.origin});
        mount(id,local);
    }
    const obs=scene.onBeforeRenderObservable.add(()=>{
        if(!current||busy)return;
        scene.onBeforeRenderObservable.remove(obs);
        start();
    });
})();
