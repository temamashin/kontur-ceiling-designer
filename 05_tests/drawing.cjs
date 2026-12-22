const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('04_app/measure.html','utf8');
const inline=html.split('<script>')[1].split('</script>')[0];
new vm.Script(inline);
const nodes={},getElementById=id=>nodes[id]??={};
const ctx={document:{getElementById}};
vm.runInNewContext(fs.readFileSync('04_app/drawing.js','utf8')+inline.split('function tracing')[0],ctx);
assert.equal(ctx.triangle([3000,4000,5000]).area,6);
assert(ctx.triangle([1,1,2]).error);
for(const [dirs,values] of [['RDLU',[4200,3500,4200,3500]],['RDLDLU',[6000,2200,2700,2300,3300,4500]],['RDLULDLU',[6400,4500,2200,2000,2000,2000,2200,4500]]]){
 const g=ctx.geometry([...dirs],values);
 const boxes=ctx.dimensions(ctx.fit(g.points,460,340));
 for(let i=0;i<boxes.length;i++)for(let j=0;j<i;j++)
  assert(Math.abs(boxes[i].cx-boxes[j].cx)>=110||Math.abs(boxes[i].cy-boxes[j].cy)>=40);
 ctx.planView(g.points,values);
 assert(!nodes.plan.innerHTML.includes('NaN'));
 getElementById('light').checked=true;
 for(let a=-180;a<180;a+=15){
  vm.runInNewContext('rotation='+a+'*Math.PI/180',ctx);
  ctx.roomView(g.points,2700);
  assert(!nodes.volume.innerHTML.includes('NaN'));
 }
}
console.log('PASS');
