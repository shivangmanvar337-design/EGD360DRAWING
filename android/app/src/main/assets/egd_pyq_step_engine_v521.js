/*
 * BE01000061 PYQ Interactive Sheet Step Engine v5.2.1
 * Scope: the 96-question chapter-wise PYQ PDF only.
 * Converts source geometry into one drawing operation per step:
 * - rectangles -> 4 individual edges
 * - polygons/polylines -> individual edges
 * - straight SVG paths -> individual segments
 * - dimensions -> extension lines, dimension line, arrowheads, label
 * - hatch polygons -> clipped hatch strokes, one stroke per step
 * - circles/arcs/ellipses/curved paths -> one exact compass/French-curve action
 * No guessed dimensions and no generic fallback geometry.
 */
(function installBE01000061PYQStepEngineV521(root) {
  'use strict';
  const bank = root && root.EGD_PYQ_ONLY_V520;
  const renderer = root && root.EGD_INTERACTIVE_SHEET_V408;
  if (!root || !bank) {
    if (root) root.EGD_PYQ_STEP_ENGINE_V521_STATUS = { ok: false, code: 'PYQ_QUESTION_BANK_NOT_LOADED' };
    return;
  }

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const num = (v) => Number.isFinite(Number(v)) ? Number(Number(v).toFixed(2)) : 0;
  const fmt = (v) => num(v).toFixed(2).replace(/\.00$/, '');
  const point = (p) => Array.isArray(p) ? { x: num(p[0]), y: num(p[1]) } : (p && Number.isFinite(+p.x) && Number.isFinite(+p.y) ? { x: num(p.x), y: num(p.y) } : null);
  const ptxt = (p) => p ? `(${fmt(p.x)}, ${fmt(p.y)})` : '(not specified)';
  const dist = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);

  function lineElement(a,b,source, extra) {
    return Object.assign({
      type: 'line', x1: num(a.x), y1: num(a.y), x2: num(b.x), y2: num(b.y),
      stroke: source.stroke || '#0f172a', strokeWidth: source.strokeWidth || 1.5,
      strokeDasharray: source.strokeDasharray || null,
      isConst: !!source.isConst
    }, extra || {});
  }
  function textElement(x,y,text,source,extra) {
    return Object.assign({
      type: 'text', x:num(x), y:num(y), text:String(text == null ? '' : text),
      size:source.size || 9, weight:source.weight || '700',
      fill:source.fill || '#0f172a', anchor:source.anchor || 'middle', isLabel:true
    }, extra || {});
  }
  function polygonElement(points, fill, stroke) {
    return { type:'polygon', points:points.map(p=>[num(p.x),num(p.y)]), fill:fill || '#0369a1', stroke:stroke || '#0369a1', strokeWidth:0.7 };
  }

  function expandPolyline(el) {
    const pts = (el.points || []).map(point).filter(Boolean);
    if (pts.length < 2) return [clone(el)];
    const ops=[];
    for(let i=1;i<pts.length;i++) ops.push(lineElement(pts[i-1],pts[i],el,{sourceEdge:i}));
    if(el.type==='polygon' && pts.length>2) ops.push(lineElement(pts[pts.length-1],pts[0],el,{sourceEdge:pts.length}));
    return ops;
  }
  function expandRect(el) {
    const x=num(el.x), y=num(el.y), w=num(el.width), h=num(el.height);
    const p=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
    return p.map((a,i)=>lineElement(a,p[(i+1)%4],el,{sourceEdge:i+1,rectEdge:true}));
  }

  function parseLinearPath(d) {
    const re=/[a-zA-Z]|[-+]?(?:\d*\.)?\d+(?:[eE][-+]?\d+)?/g;
    const t=String(d||'').match(re)||[];
    let i=0, cmd=null, x=0,y=0,sx=0,sy=0, prev=null;
    const ops=[];
    while(i<t.length){
      if(/^[a-zA-Z]$/.test(t[i])) cmd=t[i++];
      if(!cmd) return null;
      const up=cmd.toUpperCase(), rel=cmd!==up;
      if(up==='Z'){
        if(prev && (Math.abs(x-sx)>1e-8 || Math.abs(y-sy)>1e-8)) ops.push({a:{x,y},b:{x:sx,y:sy}});
        x=sx; y=sy; prev={x,y}; cmd=null; continue;
      }
      if(!['M','L','H','V'].includes(up)) return null;
      let nx=x, ny=y;
      if(up==='H') { if(i>=t.length) return null; nx=Number(t[i++])+(rel?x:0); }
      else if(up==='V') { if(i>=t.length) return null; ny=Number(t[i++])+(rel?y:0); }
      else {
        if(i+1>=t.length) return null;
        nx=Number(t[i++])+(rel?x:0); ny=Number(t[i++])+(rel?y:0);
      }
      if(!Number.isFinite(nx)||!Number.isFinite(ny)) return null;
      if(up==='M') { x=nx;y=ny;sx=x;sy=y;prev={x,y};cmd=rel?'l':'L'; }
      else { const a={x,y},b={x:nx,y:ny}; if(prev) ops.push({a,b}); x=nx;y=ny;prev={x,y}; }
    }
    return ops.length ? ops : null;
  }

  function expandPath(el) {
    const segs=parseLinearPath(el.d);
    if(!segs) return [clone(el)]; // Preserve exact curves; do not approximate Bezier/arc geometry.
    return segs.map((s,i)=>lineElement(s.a,s.b,el,{sourceSegment:i+1,pathSegment:true}));
  }

  function expandDimension(el) {
    const p1={x:num(el.x1),y:num(el.y1)}, p2={x:num(el.x2),y:num(el.y2)};
    const dx=p2.x-p1.x, dy=p2.y-p1.y, len=Math.hypot(dx,dy);
    if(len<0.01) return [clone(el)];
    const u={x:dx/len,y:dy/len}, n={x:-u.y,y:u.x};
    const ops=[];
    const e1=point(el.extStart1), e2=point(el.extStart2);
    const thin={stroke:'#64748b',strokeWidth:0.8,isConst:true};
    if(e1) ops.push({title_en:'Draw first dimension extension line', title_gu:'પ્રથમ dimension extension line દોરો', operationType:'PROJECTOR_LINE', element:lineElement(e1,p1,thin,{dimensionPart:'extension-1'})});
    if(e2) ops.push({title_en:'Draw second dimension extension line', title_gu:'બીજી dimension extension line દોરો', operationType:'PROJECTOR_LINE', element:lineElement(e2,p2,thin,{dimensionPart:'extension-2'})});
    ops.push({title_en:'Draw dimension line',title_gu:'માપ દર્શાવતી dimension line દોરો',operationType:'DIMENSION_LINE',element:lineElement(p1,p2,{stroke:'#0369a1',strokeWidth:0.9},{dimensionPart:'dimension-line'})});
    const alen=Math.min(5,Math.max(2.5,len*0.16)), aw=alen*0.42;
    const tri1=[p1,{x:p1.x+u.x*alen+n.x*aw,y:p1.y+u.y*alen+n.y*aw},{x:p1.x+u.x*alen-n.x*aw,y:p1.y+u.y*alen-n.y*aw}];
    const tri2=[p2,{x:p2.x-u.x*alen+n.x*aw,y:p2.y-u.y*alen+n.y*aw},{x:p2.x-u.x*alen-n.x*aw,y:p2.y-u.y*alen-n.y*aw}];
    ops.push({title_en:'Draw first closed dimension arrowhead',title_gu:'પ્રથમ બંધ dimension arrowhead દોરો',operationType:'DIMENSION_ARROW',element:polygonElement(tri1,'#0369a1','#0369a1')});
    ops.push({title_en:'Draw second closed dimension arrowhead',title_gu:'બીજું બંધ dimension arrowhead દોરો',operationType:'DIMENSION_ARROW',element:polygonElement(tri2,'#0369a1','#0369a1')});
    const mx=(p1.x+p2.x)/2-n.x*6, my=(p1.y+p2.y)/2-n.y*6;
    ops.push({title_en:`Write dimension label ${String(el.text||'')}`,title_gu:`${String(el.text||'')} માપનું લખાણ દર્શાવો`,operationType:'DIMENSION_LABEL',element:textElement(mx,my,el.text,{size:el.small?4.4:9,fill:'#0369a1',anchor:'middle'},{dimensionPart:'label'})});
    return ops;
  }

  function hatchSegments(pts, angleDeg, spacing) {
    if(!Array.isArray(pts)||pts.length<3) return [];
    const a=(Number(angleDeg==null?45:angleDeg))*Math.PI/180;
    const dir=[Math.cos(a),Math.sin(a)], normal=[-dir[1],dir[0]];
    const dot=(p,v)=>p[0]*v[0]+p[1]*v[1];
    const projections=pts.map(p=>dot(p,normal));
    const min=Math.min(...projections), max=Math.max(...projections), step=Math.max(1,Number(spacing||6.5));
    const segs=[]; const eps=1e-7;
    for(let offset=min+step*0.5;offset<max+eps;offset+=step){
      const ints=[];
      for(let i=0;i<pts.length;i++){
        const p=pts[i],q=pts[(i+1)%pts.length];
        const dp=dot(p,normal)-offset,dq=dot(q,normal)-offset;
        if(Math.abs(dp)<=eps) ints.push(p);
        if((dp < -eps && dq > eps)||(dp > eps && dq < -eps)){
          const t=dp/(dp-dq); ints.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
        }
      }
      const uniq=[];
      for(const p of ints) if(!uniq.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<1e-5)) uniq.push(p);
      uniq.sort((p,q)=>dot(p,dir)-dot(q,dir));
      for(let i=0;i+1<uniq.length;i+=2){const p=uniq[i],q=uniq[i+1];if(Math.hypot(q[0]-p[0],q[1]-p[1])>=0.5)segs.push({a:{x:p[0],y:p[1]},b:{x:q[0],y:q[1]}});}
    }
    return segs;
  }
  function expandHatch(el) {
    const pts=(el.points||[]).map(p=>[num(p[0]),num(p[1])]);
    const segs=hatchSegments(pts,el.angle,el.spacing);
    if(!segs.length) return [clone(el)];
    return segs.map((s,i)=>lineElement(s.a,s.b,{stroke:el.stroke||'#64748b',strokeWidth:el.strokeWidth||0.8,isConst:true},{hatchStroke:i+1,hatchAngle:num(el.angle==null?45:el.angle),hatchSpacing:num(el.spacing||6.5)}));
  }

  function describe(el, q, opType) {
    const guBase='આ પગલું અલગથી પૂર્ણ કરો અને અગાઉ દોરેલી બધી સાચી રચના જાળવો.';
    const enBase='Complete this single construction operation and retain all previously completed geometry.';
    const dims=(q.givenDimensions||[]).length ? (q.givenDimensions||[]).join(', ') : 'PDF figure/source reference; see question';
    const t=el.type;
    let titleEn='Complete one drawing operation', titleGu='એક drawing operation પૂર્ણ કરો', en=enBase, gu=guBase, params={type:t};
    if(t==='line'){
      const a={x:num(el.x1),y:num(el.y1)},b={x:num(el.x2),y:num(el.y2)}; const d=dist(a,b);
      const light=!!el.isConst || opType==='PROJECTOR_LINE';
      titleEn=light?'Draw one light construction/projector segment':'Draw one visible straight segment';
      titleGu=light?'એક હળવો construction/projector segment દોરો':'એક visible સીધી રેખાનો segment દોરો';
      en=`${light?'Using a 2H pencil and scale,':'Using an HB pencil and scale,'} draw from model coordinate ${ptxt(a)} to ${ptxt(b)}. Model-space segment length: ${fmt(d)} units. Given question data: ${dims}.`;
      gu=`${light?'2H પેન્સિલ અને સ્કેલથી':'HB પેન્સિલ અને સ્કેલથી'} મોડેલ કોઓર્ડિનેટ ${ptxt(a)} થી ${ptxt(b)} સુધી રેખા દોરો. મોડેલ-સ્પેસ લંબાઈ ${fmt(d)} યુનિટ છે. પ્રશ્નનું આપેલું માપ: ${dims}.`;
      params={type:t,start:a,end:b,modelSpaceLength:num(d),stroke:el.stroke||null,strokeWidth:el.strokeWidth||null,dash:el.strokeDasharray||null};
    } else if(t==='point'){
      const p={x:num(el.x),y:num(el.y)}; const label=el.label||el.name||'';
      titleEn=`Mark point ${label||''}`.trim(); titleGu=`બિંદુ ${label||''} દર્શાવો`.trim();
      en=`Mark one point at model coordinate ${ptxt(p)}${label?` and write label ${label}`:''}. Given question data: ${dims}.`;
      gu=`મોડેલ કોઓર્ડિનેટ ${ptxt(p)} પર બિંદુ મૂકો${label?` અને ${label} નામ લખો`:''}. પ્રશ્નનું આપેલું માપ: ${dims}.`;
      params={type:t,point:p,label};
    } else if(t==='circle'){
      const c={x:num(el.cx),y:num(el.cy)},r=num(el.r);
      titleEn='Draw one exact circle with compass'; titleGu='પરિકરથી ચોક્કસ વર્તુળ દોરો';
      en=`Set the compass at centre ${ptxt(c)} and draw one circle of model-space radius ${fmt(r)} units. Source question data: ${dims}.`;
      gu=`પરિકરનું કેન્દ્ર ${ptxt(c)} પર રાખીને ${fmt(r)} મોડેલ-યુનિટ ત્રિજ્યાનું વર્તુળ દોરો. પ્રશ્નનું આપેલું માપ: ${dims}.`;
      params={type:t,center:c,radius:r};
    } else if(t==='ellipse'){
      const c={x:num(el.cx),y:num(el.cy)},rx=num(el.rx),ry=num(el.ry);
      titleEn='Draw one exact ellipse'; titleGu='ચોક્કસ ઉપવલય (Ellipse) દોરો';
      en=`Construct the ellipse centred at ${ptxt(c)} with model-space semi-axes rx=${fmt(rx)} and ry=${fmt(ry)} units. Preserve the source rotation/transform. Source data: ${dims}.`;
      gu=`${ptxt(c)} કેન્દ્રવાળા ઉપવલયને rx=${fmt(rx)} અને ry=${fmt(ry)} મોડેલ-યુનિટ અર્ધ-અક્ષ સાથે દોરો. મૂળ rotation જાળવો. પ્રશ્નનું માપ: ${dims}.`;
      params={type:t,center:c,rx,ry,transform:el.transform||null};
    } else if(t==='arc'){
      const c={x:num(el.cx),y:num(el.cy)},r=num(el.r);
      titleEn='Draw one exact compass arc'; titleGu='પરિકરથી ચોક્કસ ચાપ દોરો';
      en=`Set the compass at ${ptxt(c)}, use radius ${fmt(r)} model units and draw the exact source arc. Source data: ${dims}.`;
      gu=`પરિકરનું કેન્દ્ર ${ptxt(c)} પર અને ત્રિજ્યા ${fmt(r)} મોડેલ-યુનિટ રાખીને મૂળ ચાપ દોરો. પ્રશ્નનું માપ: ${dims}.`;
      params={type:t,center:c,radius:r,startAngle:el.startAngle??null,endAngle:el.endAngle??null,sweepFlag:el.sweepFlag??null};
    } else if(t==='dimension'){
      titleEn=`Draw dimension ${el.text||''}`; titleGu=`${el.text||''} માપની dimension દોરો`;
      en=`Draw the dimension component for ${el.text||'the specified measurement'} using the exact source endpoints. Source data: ${dims}.`;
      gu=`${el.text||'આપેલ માપ'} માટે મૂળ endpoints જાળવી dimension component દોરો. પ્રશ્નનું માપ: ${dims}.`;
      params={type:t,text:el.text||'',start:{x:num(el.x1),y:num(el.y1)},end:{x:num(el.x2),y:num(el.y2)}};
    } else if(t==='text'){
      titleEn=`Write label: ${String(el.text||'')}`; titleGu=`લેબલ લખો: ${String(el.text||'')}`;
      en=`Write the exact annotation “${String(el.text||'')}” at model coordinate ${ptxt({x:el.x,y:el.y})}; keep it clear of geometry.`;
      gu=`મોડેલ કોઓર્ડિનેટ ${ptxt({x:el.x,y:el.y})} પર “${String(el.text||'')}” લખો અને geometry થી દૂર રાખો.`;
      params={type:t,x:num(el.x),y:num(el.y),text:String(el.text||'')};
    } else if(t==='hatch'){
      titleEn='Draw section hatching strokes'; titleGu='Section માં hatching strokes દોરો';
      en=`Draw the source hatch boundary with angle ${fmt(el.angle==null?45:el.angle)} degrees and spacing ${fmt(el.spacing||6.5)} model units. This is retained as one exact hatch action only when polygon clipping cannot be resolved.`;
      gu=`મૂળ hatch boundary માં ${fmt(el.angle==null?45:el.angle)}° ખૂણો અને ${fmt(el.spacing||6.5)} મોડેલ-યુનિટ અંતર રાખો.`;
      params={type:t,angle:num(el.angle==null?45:el.angle),spacing:num(el.spacing||6.5),points:clone(el.points||[])};
    } else if(t==='path'){
      titleEn='Draw one exact curved path'; titleGu='ચોક્કસ વક્ર માર્ગ દોરો';
      en='Use the compass/French curve to draw this exact original curved path. It is deliberately kept as one curve operation so its geometry is not distorted.';
      gu='પરિકર અથવા French curve વડે આ મૂળ વક્ર દોરો. તેની geometry બદલાય નહીં માટે તેને એક જ curve operation રાખવામાં આવ્યો છે.';
      params={type:t,path:String(el.d||'')};
    } else {
      titleEn=`Draw one ${t} operation`; titleGu=`એક ${t} drawing operation દોરો`;
      en=`Complete one ${t} source primitive using its exact stored geometry. Source data: ${dims}.`;
      gu=`મૂળ સંગ્રહિત geometry પ્રમાણે એક ${t} primitive પૂર્ણ કરો. પ્રશ્નનું માપ: ${dims}.`;
      params=clone(el);
    }
    return {titleEn,titleGu,en,gu,params};
  }

  function makeOperation(el, srcStage, phase, operationType, q, titleOverride) {
    const d=describe(el,q,operationType);
    const stepEl=clone(el);
    stepEl.id = stepEl.id || `${q.diagramId}-OP-${srcStage}`;
    return {
      sourceStage:srcStage, phase:phase || `Stage ${srcStage}`,
      operationType:operationType || String(el.type||'DRAW').toUpperCase(),
      title:titleOverride||d.titleEn,title_en:titleOverride||d.titleEn,title_gu:d.titleGu,
      instruction_en:d.en,instruction_gu:d.gu,instruction:d.en,en:d.en,gu:d.gu,
      drawingAction:{type:el.type,elementId:stepEl.id},geometryParameters:d.params,
      lineStyle:{stroke:el.stroke||null,strokeWidth:el.strokeWidth||null,dash:el.strokeDasharray||null,isConstruction:!!el.isConst},
      pointLabels:[stepEl.label,stepEl.name].filter(Boolean),elements:[stepEl]
    };
  }

  function expandElement(el,srcStage,phase,q) {
    if(!el || typeof el!=='object') return [];
    let elements=[];
    if(el.type==='rect') elements=expandRect(el).map(x=>({el:x,op:'LINE'}));
    else if(el.type==='polygon'||el.type==='polyline') elements=expandPolyline(el).map(x=>({el:x,op:'LINE'}));
    else if(el.type==='path') elements=expandPath(el).map(x=>({el:x,op:x.type==='line'?'LINE':'CURVE'}));
    else if(el.type==='hatch') elements=expandHatch(el).map(x=>({el:x,op:'HATCH'}));
    else if(el.type==='dimension'||el.isDim) elements=expandDimension(el).map(x=>({el:x.element,op:x.operationType,title:x.title_en,titleGu:x.title_gu}));
    else elements=[{el:clone(el),op:String(el.type||'DRAW').toUpperCase()}];
    return elements.map(x=>{
      const op=makeOperation(x.el,srcStage,phase,x.op,q,x.title);
      if(x.titleGu) op.title_gu=x.titleGu;
      return op;
    });
  }

  function normalizeMetrics(metrics,q,stepCount) {
    const out=[];
    (Array.isArray(metrics)?metrics:[]).forEach(m=>{
      if(Array.isArray(m)&&m.length>=2) out.push([String(m[0]),String(m[1])]);
      else if(m&&typeof m==='object'&&m.label!=null) out.push([String(m.label),String(m.value==null?'':m.value)]);
    });
    const extras=[['Exam',`${q.sourcePaper} • ${q.sourceExamQuestion}`],['Marks',String(q.marks||'—')],['Drawing Steps',String(stepCount)]];
    for(const e of extras) if(out.length<4) out.push(e);
    return out.slice(0,4);
  }

  function getDetailedModel(questionId) {
    const q=bank.getQuestion(questionId);
    if(!q || !q.requiresDrawing) return null;
    const raw=bank.getModel(q.questionId);
    if(!raw || !Array.isArray(raw.steps)) return null;
    const model=clone(raw), operations=[];
    model.steps.forEach((st,si)=>{
      const stage=Number(st.sourceStage||si+1);
      const phase=st.phase||st.title||`Stage ${stage}`;
      (st.elements||[]).forEach(el=>operations.push(...expandElement(el,stage,phase,q)));
    });
    operations.forEach((op,i)=>{op.stepNumber=i+1;op.totalSteps=operations.length;op.elements[0].id=`${q.diagramId}-STEP-${i+1}`;});
    model.steps=operations;
    model.totalSteps=operations.length;
    model.stepGranularity='ONE_MANUAL_VECTOR_OPERATION_PER_STEP';
    model.metrics=normalizeMetrics(model.metrics,q,operations.length);
    model.questionMetadata={questionId:q.questionId,chapterId:q.chapterId,chapterTitle:q.chapterTitle,sourcePaper:q.sourcePaper,sourceExamQuestion:q.sourceExamQuestion,marks:q.marks,sourcePdfPage:q.sourcePdfPage,givenDimensions:clone(q.givenDimensions||[]),mappingStatus:q.mappingStatus};
    model.sourceQuestion={questionId:q.questionId,chapterId:q.chapterId,sourcePaper:q.sourcePaper,sourceExamQuestion:q.sourceExamQuestion,sourcePdfPage:q.sourcePdfPage,questionText:q.questionText};
    model.sourceQuestionText=q.questionText||'';
    const dimCount=(model.dimensionAudit&&model.dimensionAudit.existingDimensionPrimitiveCount)||0;
    const hasSrcWarn=(model.geometryMeta&&(model.geometryMeta.sourceGeometryVerified===false||model.geometryMeta.internalDetailsVerified===false))||/assumption/i.test(String(model.qualityStatus||''))||dimCount===0||Number(q.chapterId)===6;
    if(hasSrcWarn){
      model.validationStatus='VALIDATION_PENDING';
      model.validationNote=`FACULTY_REVIEW_REQUIRED: ${q.questionId} (${q.sourcePaper} ${q.sourceExamQuestion}) — ${Number(q.chapterId)===6?'verify pictorial object details & dimensions against original PDF figure.':(dimCount===0?'source vector model has no dimension-arrow primitives yet; verify against original PDF figure.':'verify explicit assumption/geometry against original PDF figure.')}`;
    } else {
      model.validationStatus='PASSED';
      model.validationNote='';
    }
    return model;
  }

  function mountQuestion(questionId,startStep) {
    const q=bank.getQuestion(questionId);
    if(!q) return {ok:false,code:'QUESTION_NOT_FOUND',questionId};
    if(!q.requiresDrawing) return {ok:false,code:'THEORY_QUESTION_NO_INTERACTIVE_SHEET',question:q};
    const model=getDetailedModel(questionId);
    if(!model || !model.steps.length) return {ok:false,code:'EXACT_DRAWING_MODEL_UNAVAILABLE',question:q};
    if(!renderer || typeof renderer.mountExactSheetV408!=='function') return {ok:false,code:'INTERACTIVE_RENDERER_NOT_LOADED',question:q};
    const renderQuestion=Object.assign({},q,{title:`CHAPTER ${q.chapterId} • ${q.sourcePaper} • ${q.sourceExamQuestion}`,category:'PYQ SOLUTION'});
    renderer.mountExactSheetV408(renderQuestion,model,startStep||1);
    return {ok:true,question:q,model,stepCount:model.steps.length};
  }

  const api={
    version:'5.2.1',baseVersion:'5.2.0',questionCount:bank.questionCount,drawingQuestionCount:bank.drawingQuestionCount,
    theoryQuestionCount:bank.questionCount-bank.drawingQuestionCount,
    getQuestion:id=>bank.getQuestion(id),getQuestionsByChapter:ch=>bank.getQuestionsByChapter(ch),
    getModel:getDetailedModel,mountQuestion,getAuditSummary(){
      const qs=bank.questions;let total=0,min=Infinity,max=0,failed=0,dimWithArrow=0,dimNoArrow=0;const perChapter={};
      qs.filter(q=>q.requiresDrawing).forEach(q=>{
        const m=getDetailedModel(q.questionId);if(!m){failed++;return;}const n=m.steps.length;total+=n;min=Math.min(min,n);max=Math.max(max,n);
        const a=m.dimensionAudit&&m.dimensionAudit.existingDimensionPrimitiveCount||0;if(a>0)dimWithArrow++;else dimNoArrow++;
        perChapter[q.chapterId]=(perChapter[q.chapterId]||0)+1;
      });
      return {questionCount:qs.length,drawingQuestionCount:qs.filter(q=>q.requiresDrawing).length,theoryQuestionCount:qs.filter(q=>!q.requiresDrawing).length,uniqueDiagramIds:new Set(qs.filter(q=>q.requiresDrawing).map(q=>q.diagramId)).size,uniqueGeneratorIds:new Set(qs.filter(q=>q.requiresDrawing).map(q=>q.generatorId)).size,stepCount:total,minSteps:min===Infinity?0:min,maxSteps:max,failedDrawings:failed,diagramsWithSourceDimensionPrimitives:dimWithArrow,diagramsWithoutSourceDimensionPrimitives:dimNoArrow,chapterDrawingCounts:perChapter};
    }
  };
  root.EGD_PYQ_STEP_ENGINE_V521=api;
  root.EGD_PYQ_STEP_ENGINE_V521_STATUS={ok:true,questionCount:bank.questionCount,drawingQuestionCount:bank.drawingQuestionCount,stepGranularity:'ONE_MANUAL_VECTOR_OPERATION_PER_STEP'};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
