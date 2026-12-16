// Run from File > Scripts > Run Script File in a saved practice project.
// Abra em File > Scripts > Run Script File num projeto de treino salvo.
(function(){
 if(!app.project){alert("Open a practice project. Abra um projeto de treino.");return;}
 app.beginUndoGroup("Orbit Title");
 try{
  var fps = 30;
  var entranceFrames = 8;
  var c=app.project.items.addComp("Orbit Title",1080,1920,1,6,fps);
  var title=c.layers.addText("ORBIT");
  var prop=title.property("ADBE Text Properties").property("ADBE Text Document");
  var doc=prop.value;
  doc.fontSize=118;doc.applyFill=true;doc.fillColor=[1,1,1];
  doc.justification=ParagraphJustification.CENTER_JUSTIFY;
  prop.setValue(doc);
  var tr=title.property("ADBE Transform Group");
  var opacity=tr.property("ADBE Opacity");
  var pos=tr.property("ADBE Position");
  opacity.setValueAtTime(0,0);
  opacity.setValueAtTime(entranceFrames/fps,100);
  pos.setValueAtTime(0,[540,500]);
  pos.setValueAtTime(entranceFrames/fps,[540,410]);
  c.openInViewer();
 }finally{app.endUndoGroup();}
}());
