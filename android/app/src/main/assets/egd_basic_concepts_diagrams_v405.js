/* EGD Drafting Studio v4.0.5 — question-specific Basic Concepts diagrams.
 * These are genuine source-task constructions, not generic placeholder geometry.
 * Coordinates are drawing-space units; the common sheet studio fits them uniformly.
 */
(function(root){
  'use strict';
  const T=(x,y,text,size=10,fill='#0f172a',anchor='start',weight='700')=>({type:'text',x,y,text,size,fill,anchor,weight,isLabel:true});
  const L=(x1,y1,x2,y2,stroke='#0f172a',w=1.5,dash=null)=>({type:'line',x1,y1,x2,y2,stroke,strokeWidth:w,strokeDasharray:dash,isConst:!!dash});
  const C=(cx,cy,r,stroke='#0f172a',w=1.5,fill='none')=>({type:'circle',cx,cy,r,stroke,strokeWidth:w,fill});
  const P=(pts,stroke='#0f172a',w=1.8,closed=false)=>({type:closed?'polygon':'polyline',points:pts,stroke,strokeWidth:w,fill:'none'});
  const D=(x1,y1,x2,y2,text)=>({type:'dimension',x1,y1,x2,y2,text,isDim:true});
  const step=(title,instruction,formula,elements,phase)=>({phase:phase||title,title,instruction,formula,tip:'Keep construction geometry thin; retain exact dimensions and labels.',elements});

  function model(qid){
    if(qid==='BC-P1'){
      const rows=[
        ['CONTINUOUS THICK','Visible outlines',null,2.8],
        ['CONTINUOUS THIN','Dimensions, leaders, extension, construction, hatching',null,1.0],
        ['DASHED THICK','Hidden edges','10,5',2.6],
        ['CHAIN THIN','Centre, symmetry, locus and pitch circles','10,3,1.5,3',1.0],
        ['CHAIN THIN + THICK ENDS','Cutting-plane line','10,3,1.5,3',1.0],
        ['CONTINUOUS THIN — FREEHAND','Irregular boundary / short break',null,1.0],
        ['CONTINUOUS THIN — ZIGZAG','Long break line',null,1.0]
      ];
      const x1=250,x2=680,y0=78,dy=47;
      const lines=rows.map((r,i)=>{
        const y=y0+i*dy;
        if(i===4) return [L(x1,y,x2,y,'#0f172a',1.0,'10,3,1.5,3'),L(x1,y-5,x1+10,y-5,'#0f172a',2.6),L(x2-10,y-5,x2,y-5,'#0f172a',2.6)];
        if(i===5){ const pts=[]; for(let k=0;k<=24;k++){const xx=x1+(x2-x1)*k/24; pts.push([xx,y+Math.sin(k*1.65)*3.2]);} return [P(pts,'#0f172a',1.1,false)]; }
        if(i===6) return [P([[x1,y+5],[x1+22,y-5],[x1+44,y+5],[x1+66,y-5],[x1+88,y+5],[x2,y+5]],'#0f172a',1.1,false)];
        return [L(x1,y,x2,y,'#0f172a',r[3],r[2])];
      }).flat();
      return {solutionType:'BIS Standard — Seven Types of Lines',sourceRef:{chapter:0,questionId:qid},viewBox:{minX:35,minY:30,width:690,height:390},calcLines:['Seven line conventions shown separately according to the supplied question.','Thick and thin line weights are visually distinguished; not a dimensioned plate.'],metrics:[['Line Types','7'],['Standard','BIS SP-46 (verify edition against course source)'],['Drawing','Line convention chart']],steps:[
        step('Set seven line rows','Establish seven independent horizontal sample rows with equal spacing.','7 line-type rows', [L(235,55,235,385,'#cbd5e1',0.7,'3,3'),...rows.map((r,i)=>T(44,y0+i*dy+4,r[0],9,'#1d4ed8'))]),
        step('Draw all seven line conventions','Draw the exact continuous, dashed, chain, thick-ended, freehand and zigzag examples.','Continuous / dashed / chain / break-line conventions',lines),
        step('Label engineering applications','Add the correct use of each line type from the supplied question.','Visible • Dimension • Hidden • Centre • Cutting plane • Break',rows.map((r,i)=>T(250,y0+i*dy+17,r[1],8.5,'#334155')))
      ]};
    }

    if(qid==='BC-P2'){
      const x=65,y=80,s=2,w=185*s,h=65*s,x1=x+50*s,x2=x+115*s,x3=x+w;
      const rowLines=[];
      // left column: 9 mm header + seven 8 mm rows = 65 mm.
      let yy=y+9*s; rowLines.push(L(x,yy,x1,yy)); for(let i=1;i<=7;i++){yy=y+(9+8*i)*s;rowLines.push(L(x,yy,x1,yy));}
      // right 70 mm column: 25 + 24 + 16 mm.
      rowLines.push(L(x2,y+25*s,x3,y+25*s)); rowLines.push(L(x2,y+49*s,x3,y+49*s));
      // central 65 mm column divisions (small field cells).
      rowLines.push(L(x1,y+20*s,x2,y+20*s)); rowLines.push(L(x1,y+42*s,x2,y+42*s));
      const cells=[T(x+10,y+15,'ROLL / ENROLMENT',7),T(x+10,y+31,'NAME',7),T(x+10,y+47,'SUBJECT / BRANCH',7),T(x1+8,y+15,'TITLE / DRAWING NAME',7),T(x1+8,y+34,'SCALE  1 : 1',9,'#1d4ed8'),T(x1+8,y+58,'DATE / SHEET NO.',7),T(x2+8,y+14,'INSTITUTE / CLASS',7),T(x2+8,y+39,'REMARKS',7),T(x2+8,y+60,'SIGNATURE',7)];
      // First-angle symbol: simplified side-view frustum and end-view circles, with specified nominal sizes.
      const sx=x2+38, sy=y+91;
      const sym=[L(sx,sy-14,sx+40,sy-8,'#0f172a',1.2),L(sx,sy+14,sx+40,sy+8,'#0f172a',1.2),L(sx,sy-14,sx,sy+14,'#0f172a',1.2),L(sx+40,sy-8,sx+40,sy+8,'#0f172a',1.2),C(sx+68,sy,12,'#0f172a',1.2),C(sx+68,sy,6,'#0f172a',1.0),T(sx+20,sy+31,'L = 20 mm',6.8,'#0f172a','middle'),T(sx+68,sy+31,'Ø12 / Ø6',6.8,'#1d4ed8','middle')];
      return {solutionType:'Title Block — 185 × 65 mm',sourceRef:{chapter:0,questionId:qid},viewBox:{minX:35,minY:45,width:540,height:260},calcLines:['Overall width = 50 + 65 + 70 = 185 mm.','Overall height = 9 + 7×8 = 65 mm; right rows = 25 + 24 + 16 = 65 mm.','First-angle symbol: outer Ø12 mm, inner Ø6 mm, nominal length 20 mm.'],metrics:[['Overall','185 × 65 mm'],['Columns','50 / 65 / 70 mm'],['Rows','9 + 7×8; 25 + 24 + 16'],['Scale','1:1']],steps:[
        step('Draw the 185 × 65 mm outer block','Draw the title-block boundary and divide the width into 50 mm, 65 mm and 70 mm columns.','185 = 50 + 65 + 70 mm',[{type:'rect',x,y,width:w,height:h,fill:'none',stroke:'#0f172a',strokeWidth:2},L(x1,y,x1,y+h),L(x2,y,x2,y+h),D(x,y+h+17,x+w,y+h+17,'185 mm'),T(x+w/2,y-12,'TITLE BLOCK — SCALE 1:1',10,'#1d4ed8','middle')]),
        step('Construct the specified cell rows','Divide the left column into 9 mm plus seven 8 mm rows; divide the right column into 25 mm, 24 mm and 16 mm rows; add the central fields.','Left: 9 + 7×8 = 65 mm | Right: 25 + 24 + 16 = 65 mm',[...rowLines,L(x,y+h,x+w,y+h),L(x1,y+h,x2,y+h),...cells]),
        step('Add first-angle projection symbol and labels','Add the first-angle projection symbol with Ø12, Ø6 and 20 mm nominal length; add the scale and title-block field labels.','Symbol: Ø12 / Ø6 / 20 mm; SCALE 1:1',sym)
      ]};
    }

    if(qid==='SH1-Q1'){
      const scale=1.75, ox=75, oy=150;
      const bx=128*scale, by=100*scale, nominalTop=100*scale, ch=40*scale/Math.sqrt(2);
      const topR=ox+nominalTop, botR=ox+bx, topY=oy, botY=oy+by;
      const outline=[[ox,topY],[topR,topY],[botR,topY+ch],[botR,botY],[ox,botY]];
      const holes=[{x:40,y:38,d:40,label:'Ø40'},{x:40,y:63,d:20,label:'Ø20-1'},{x:65,y:63,d:20,label:'Ø20-2'},{x:90,y:38,d:20,label:'Ø20-3'},{x:90,y:63,d:20,label:'Ø20-4'}];
      function plate(panelX,unidir){
        const sx=panelX, sy=125, pts=outline.map(([x,y])=>[sx+(x-ox),sy+(y-topY)]);
        const es=[P(pts,'#0f172a',2.2,true)];
        for(const h of holes){const cx=sx+(ox+h.x*scale-ox),cy=sy+h.y*scale; es.push(C(cx,cy,h.d*scale/2,'#0f172a',1.7)); es.push(C(cx,cy,2,'#dc2626',0.8,'#dc2626')); es.push(T(cx+6,cy-5,h.label,7,'#1d4ed8'));}
        es.push(T(sx+bx/2,sy+by+30,unidir?'(b) UNIDIRECTIONAL':'(a) ALIGNED',9,'#1d4ed8','middle'));
        es.push(T(sx+bx/2,sy-15,'PLATE — 128 × 100 mm (nominal)',8,'#0f172a','middle'));
        // top/base/height dimension annotations.
        es.push(D(sx,sy+by+10,sx+bx,sy+by+10,'128 mm'));
        es.push(D(sx-15,sy,sx-15,sy+by,'100 mm'));
        es.push(D(sx,sy-8,sx+nominalTop,sy-8,'100 mm top (nominal)'));
        return es;
      }
      const discrepancy=40*(1-Math.cos(Math.PI/4)); // 1.715? use horizontal/vertical sum? actual base-top =28; compare 40/sqrt2 =28.284
      const delta=40/Math.sqrt(2)-(128-100);
      return {solutionType:'Dimensioning Plate — Aligned & Unidirectional',sourceRef:{chapter:0,questionId:qid},viewBox:{minX:35,minY:65,width:740,height:430},calcLines:['Base = 128 mm; height = 100 mm; top width = 100 mm (nominal).','Chamfer 40 mm at 135° has horizontal/vertical projections 28.284 mm; base − top = 28 mm (0.284 mm nominal discrepancy).','Hole centres: Ø40 at (40,38); Ø20 at (40,63), (65,63), (90,38), (90,63).'],metrics:[['Plate','128 × 100 mm'],['Top','100 mm nominal'],['Chamfer','40 mm @ 135°'],['Holes','Ø40 ×1; Ø20 ×4'],['Dimension methods','Aligned + Unidirectional']],steps:[
        step('Draw plate outline and centre references','Construct the nominal plate outline with 128 mm base, 100 mm height, 100 mm top and the 40 mm / 135° chamfer.','Chamfer projection = 40/√2 = 28.284 mm',[...plate(70,false).slice(0,1),T(70,98,'ALIGNED DIMENSIONING',9,'#1d4ed8'),T(70,385,`Nominal mismatch: ${Math.abs(delta).toFixed(3)} mm`,8,'#b45309')]),
        step('Locate and draw the five holes','Plot the Ø40 and four Ø20 holes at the exact coordinates listed in the question.','(40,38) Ø40; (40,63), (65,63), (90,38), (90,63) Ø20',plate(70,false).slice(1,16)),
        step('Add aligned dimensions','Dimension the plate and hole locations using the aligned method; dimension text follows the measured line direction.','Aligned dimensions',plate(70,false).slice(16)),
        step('Add unidirectional dimensions','Show the same plate and hole positions with all dimension text reading from the bottom of the sheet.','Unidirectional dimensions',plate(400,true))
      ]};
    }

    if(qid==='SH1-Q2'){
      const A=[85,145],B=[340,145],mid=[212.5,145],arcR=155;
      const angO=[500,190], r=85, a1=-Math.PI/3, a2=0, bis=-Math.PI/6;
      const OA=[angO[0]+r*Math.cos(a1),angO[1]+r*Math.sin(a1)], OB=[angO[0]+r*Math.cos(a2),angO[1]+r*Math.sin(a2)], OC=[angO[0]+r*Math.cos(bis),angO[1]+r*Math.sin(bis)];
      const arc1=[[],[]];
      const pts=(cx,cy,rr,a,b)=>Array.from({length:31},(_,i)=>{const t=a+(b-a)*i/30;return [cx+rr*Math.cos(t),cy+rr*Math.sin(t)];});
      return {solutionType:'Perpendicular Bisector & Angle Bisector',sourceRef:{chapter:0,questionId:qid},viewBox:{minX:35,minY:45,width:690,height:330},calcLines:['Line segment AB = 8.5 cm = 85 mm.','Perpendicular bisector is constructed using equal-radius arcs from A and B (radius greater than 42.5 mm).','The question does not specify ∠AOB; the 60° angle shown is an illustrative construction, not a given value.'],metrics:[['AB','85 mm'],['Bisector','Perpendicular at midpoint'],['Angle','Illustrative 60° (not specified)']],steps:[
        step('Draw AB = 85 mm and mark midpoint datum','Draw the 85 mm line segment AB and establish its midpoint with equal end arcs.','AB = 85 mm',[L(A[0],A[1],B[0],B[1],'#0f172a',2.2),T(A[0],A[1]+18,'A',9),T(B[0],B[1]+18,'B',9),T(mid[0],mid[1]+18,'M',8,'#1d4ed8','middle')]),
        step('Construct perpendicular bisector CD','With equal radius greater than 42.5 mm from A and B, draw intersecting arcs and join their intersections C and D.','AC = AD = BC = BD > 42.5 mm',[P(pts(A[0],A[1],arcR,-Math.PI/2,Math.PI/2),'#94a3b8',1,false),P(pts(B[0],B[1],arcR,Math.PI/2,3*Math.PI/2),'#94a3b8',1,false),L(mid[0],25,mid[0],270,'#2563eb',1.8,'5,3'),T(mid[0]+9,44,'C',9,'#1d4ed8'),T(mid[0]+9,260,'D',9,'#1d4ed8')]),
        step('Draw angle AOB (illustrative 60°)','Construct a clearly labelled 60° example because the question does not state a numerical angle.','Illustrative only: ∠AOB = 60°',[L(angO[0],angO[1],OA[0],OA[1],'#0f172a',2),L(angO[0],angO[1],OB[0],OB[1],'#0f172a',2),T(angO[0]-8,angO[1]+15,'O',9),T(OB[0]+4,OB[1]+2,'B',9),T(OA[0]-8,OA[1]-2,'A',9),P(pts(angO[0],angO[1],45,a1,a2),'#94a3b8',1.2,false),T(angO[0]+54,angO[1]-9,'60° illustrative',8,'#b45309')]),
        step('Construct angle bisector OC','Bisect the angle by equal-radius arcs from the two arms and join O to the arc intersection.','∠AOC = ∠COB = 30° in the illustrative example',[L(angO[0],angO[1],OC[0],OC[1],'#dc2626',2.2),C(OC[0],OC[1],3,'#dc2626',1,'#dc2626'),T(OC[0]+6,OC[1]-6,'C',9,'#dc2626')])
      ]};
    }

    if(qid==='SH1-Q3'){
      const A=[85,270], B=[485,270], end=[330,70], parts=5;
      const rayPts=Array.from({length:parts+1},(_,i)=>[A[0]+i*(end[0]-A[0])/parts,A[1]+i*(end[1]-A[1])/parts]);
      const basePts=Array.from({length:parts+1},(_,i)=>[A[0]+i*(B[0]-A[0])/parts,A[1]]);
      return {solutionType:'Equal Division of 80 mm Line into Five Parts',sourceRef:{chapter:0,questionId:qid},viewBox:{minX:35,minY:35,width:570,height:300},calcLines:['AB = 8 cm = 80 mm.','Number of equal parts = 5.','Each part = 80/5 = 16 mm.'],metrics:[['AB','80 mm'],['Parts','5'],['Each part','16 mm']],steps:[
        step('Draw AB = 80 mm','Draw the 80 mm horizontal line segment AB and mark the acute construction ray from A.','AB = 80 mm',[L(A[0],A[1],B[0],B[1],'#0f172a',2.2),T(A[0],A[1]+18,'A',9),T(B[0],B[1]+18,'B',9),L(A[0],A[1],end[0],end[1],'#2563eb',1.5),T(end[0]+6,end[1],'Y',9,'#2563eb')]),
        step('Mark five equal divisions on the ray','With the compass set to one convenient constant spacing, mark X1 through X5 on the ray.','AX1 = X1X2 = … = X4Y',[P(rayPts,'#2563eb',1.2,false),...rayPts.map((p,i)=>C(p[0],p[1],2.5,'#2563eb',1,'#2563eb')),...rayPts.slice(1).map((p,i)=>T(p[0]+4,p[1]-5,`X${i+1}`,7,'#1d4ed8'))]),
        step('Join the fifth ray division to B','Draw the line from the fifth division point Y to endpoint B.','Join YB',[L(end[0],end[1],B[0],B[1],'#0f172a',1.4)]),
        step('Draw parallels and mark equal segments','Through X1, X2, X3 and X4 draw parallels to YB to divide AB into five equal parts.','AC = CD = DE = EF = FB = 16 mm',[...basePts.slice(1,-1).map((p,i)=>{const t=(p[0]-A[0])/(B[0]-A[0]);return L(p[0],p[1],A[0]+t*(end[0]-A[0]),A[1]+t*(end[1]-A[1]),'#0ea5e9',1.0,'4,3');}),...basePts.map((p,i)=>C(p[0],p[1],2.5,'#dc2626',1,'#dc2626')),...['A','C','D','E','F','B'].map((s,i)=>T(basePts[i][0],basePts[i][1]+18,s,8)),D(A[0],A[1]+35,B[0],B[1]+35,'80 mm'),T(285,320,'5 equal parts × 16 mm',9,'#1d4ed8','middle')])
      ]};
    }

    if(qid==='SH1-Q4'){
      const s=50, ns=[3,4,5,6,7,8,9], centers=ns.map(n=>{const R=s/(2*Math.sin(Math.PI/n));return {n,R,d:Math.sqrt(R*R-(s/2)**2)};});
      const all=[]; const cellW=170,cellH=150, startX=70,startY=95;
      centers.forEach((c,i)=>{
        const row=i<4?0:1, col=i<4?i:i-4, cx=startX+col*cellW+cellW/2, cy=startY+row*cellH+73;
        const Rpx=c.R*0.74, dpx=c.d*0.74;
        const points=Array.from({length:c.n},(_,k)=>{const a=-Math.PI/2-Math.PI/c.n+k*2*Math.PI/c.n;return [cx+Rpx*Math.cos(a),cy+dpx+Rpx*Math.sin(a)];});
        all.push(P(points,'#0f172a',1.8,true),L(cx,cy-55,cx,cy+dpx+Rpx+8,'#93c5fd',0.9,'3,3'),T(cx,cy+Rpx+dpx+20,`${c.n}-SIDED`,8,'#1d4ed8','middle'));
      });
      const calc=centers.map(c=>`n=${c.n}: R=${c.R.toFixed(3)} mm; centre distance d=${c.d.toFixed(3)} mm`);
      return {solutionType:'Universal Regular Polygon Construction — Side 50 mm',sourceRef:{chapter:0,questionId:qid},viewBox:{minX:30,minY:25,width:740,height:445},calcLines:['Given AB = 50 mm.','For n sides: R = s/(2 sin(π/n)); centre distance from AB = √(R²−(s/2)²).',...calc],metrics:[['Side AB','50 mm'],['Polygons','3, 4, 5, 6, 7, 8, 9 sides'],['Method','Exact circumcentre geometry']],steps:[
        step('Draw base AB and perpendicular bisector','Draw AB = 50 mm and its perpendicular bisector. This is the centre locus for all regular polygons with the same side.','AB = 50 mm',[L(80,80,160,80,'#0f172a',2),T(80,98,'A',8),T(160,98,'B',8),L(120,48,120,125,'#2563eb',1.3,'4,3'),T(125,52,'Perpendicular bisector',8,'#1d4ed8')]),
        step('Calculate and mark exact polygon centres','Calculate circumradius R and perpendicular centre distance d for each polygon from 3 to 9 sides.','R = s / (2 sin(π/n)); d = √(R² − (s/2)²)',centers.map((c,i)=>{const cx=105+i*82;return [L(cx,60,cx,120,'#94a3b8',0.8,'3,3'),C(cx,60+c.d*0.5,2,'#2563eb',1,'#2563eb'),T(cx,48,`${c.n}: d=${c.d.toFixed(1)}`,7,'#1d4ed8','middle')];}).flat()),
        step('Construct regular polygons from 3 to 9 sides','Using the calculated centre for each n, draw the circumcircle/polygon passing through the common 50 mm base chord.','Seven exact regular polygons; common side = 50 mm',all)
      ]};
    }
    return null;
  }

  const ids=['BC-P1','BC-P2','SH1-Q1','SH1-Q2','SH1-Q3','SH1-Q4'];
  const api={version:'4.0.5',getModel:(qid)=>model(String(qid||'').toUpperCase().trim()),listQuestionIds:()=>ids.slice()};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  if(root) root.EGD_BASIC_CONCEPTS_V405=api;
})(typeof window!=='undefined'?window:globalThis);
