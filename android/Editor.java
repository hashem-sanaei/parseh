package dev.pages.parsehjournal;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.util.AtomicFile;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;

public final class Editor extends Activity {
 static final String ORIGIN="https://appassets.androidplatform.net";
 static final String PAGE=ORIGIN+"/editor/index.html";
 WebView web;
 WebMessagePort channel;
 ValueCallback<Uri[]> picker;
 byte[] export;
 Store db;
 boolean manager,editable,dead;
 String source;
 static AtomicFile file(Context ctx,String id){
  if(id==null||!id.matches("(tehran|[a-f0-9-]{36})"))throw new IllegalArgumentException();
  return new AtomicFile(new File(ctx.getDir("manual",0),id+".json"));
 }
 static void write(AtomicFile f,JSONObject data)throws Exception{
  FileOutputStream out=f.startWrite();
  try{out.write(data.toString().getBytes("UTF-8"));f.finishWrite(out);}
  catch(Exception e){f.failWrite(out);throw e;}
 }
 static JSONObject read(Context ctx,String id)throws Exception{
  return new JSONObject(new String(file(ctx,id).readFully(),"UTF-8"));
 }
 static void launch(Trips trips,JSONObject data,boolean manager,boolean edit){
  Store.io.execute(()->{
   try{
    File input=File.createTempFile("studio-", ".json", trips.getCacheDir());
    write(new AtomicFile(input),data);
    Intent intent=new Intent(trips,Editor.class).putExtra("input",input.getName()).putExtra("manager",manager).putExtra("editable",edit);
    trips.runOnUiThread(()->{if(!trips.isFinishing()&&!trips.isDestroyed())trips.startActivityForResult(intent,72);});
   }catch(Exception e){trips.runOnUiThread(()->trips.fail("باز کردن ویرایشگر ممکن نشد."));}
  });
 }
 static WebResourceResponse blocked(){
  return new WebResourceResponse("text/plain","UTF-8",403,"Denied",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
 }
 WebResourceResponse content(WebResourceRequest request){
  Uri uri=request.getUrl();
  if(!"https".equals(uri.getScheme()))return blocked();
  if(!"appassets.androidplatform.net".equals(uri.getAuthority()))return request.isForMainFrame()?blocked():null;
  String p=uri.getPath();
  if(p==null||p.contains("..")||!p.matches("/editor/[a-zA-Z0-9_./-]+"))return blocked();
  String type=p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":p.endsWith(".woff2")?"font/woff2":p.endsWith(".html")?"text/html":p.endsWith(".svg")?"image/svg+xml":"image/png";
  Map<String,String> h=new HashMap<>();
  h.put("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src https: data: blob:; connect-src https://routing.openstreetmap.de; base-uri 'none'; form-action 'none'; frame-src 'none'");
  h.put("Cache-Control","no-store");
  try{return new WebResourceResponse(type,"UTF-8",200,"OK",h,getAssets().open(p.substring(1)));}
  catch(IOException e){return blocked();}
 }
 public void onCreate(Bundle b){
  super.onCreate(b);db=Store.get(this);
  source=getIntent().getStringExtra("input");manager=getIntent().getBooleanExtra("manager",false);editable=getIntent().getBooleanExtra("editable",false);
  web=new WebView(this);WebSettings opts=web.getSettings();
  opts.setJavaScriptEnabled(true);opts.setDomStorageEnabled(true);
  opts.setAllowFileAccess(false);opts.setAllowContentAccess(false);
  opts.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  opts.setUserAgentString(opts.getUserAgentString()+" Parseh/1.4 (+https://parseh-journal.pages.dev/)");
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return true;}
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){return content(req);}
   public void onPageFinished(WebView view,String url){
    if(!PAGE.equals(url)||channel!=null||dead)return;
    WebMessagePort[] pair=web.createWebMessageChannel();channel=pair[0];
    channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
     public void onMessage(WebMessagePort port,WebMessage message){
      if(dead||!PAGE.equals(web.getUrl())||message.getData()==null)return;
      Store.io.execute(()->handle(message.getData()));
     }
    });
    web.postWebMessage(new WebMessage("start",new WebMessagePort[]{pair[1]}),Uri.parse(ORIGIN));
   }
  });
  web.setWebChromeClient(new WebChromeClient(){
   public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> result,FileChooserParams params){
    if(!PAGE.equals(v.getUrl()))return false;
    if(picker!=null)picker.onReceiveValue(null);picker=result;
    String types=Arrays.toString(params.getAcceptTypes());
    Intent choose=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
     .setType(types.contains("image")?"image/*":"*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
    try{startActivityForResult(choose,4);}catch(Exception e){picker=null;result.onReceiveValue(null);}
    return true;
   }
  });
  FrameLayout root=new FrameLayout(this);
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));
  root.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
  setContentView(root);web.loadUrl(PAGE);
 }
 void reply(int seq,JSONObject result){
  runOnUiThread(()->{if(!dead&&channel!=null)channel.postMessage(new WebMessage("["+seq+","+result.toString()+"]"));});
 }
 void handle(String raw){
  int seq=-1;
  try{
   JSONObject msg=new JSONObject(raw);seq=msg.getInt("seq");String op=msg.getString("action");JSONObject data=msg.getJSONObject("data");
   JSONObject result=new JSONObject();
   switch(op){
    case "init":
     result=new JSONObject(new String(new AtomicFile(new File(getCacheDir(),source)).readFully(),"UTF-8"));
     result.put("manager",manager).put("editable",editable);break;
    case "save":{
     if(!editable)throw new IOException();
     String id=data.getString("id");
     AtomicFile f=file(this,id);
     data.put("action","save");
     write(f,data);
     if(manager){
      result=Store.api("drafts",data,db.token());
      if(result.has("revision"))f.delete();
     }else{
      result.put("id",id).put("name",data.getString("name")).put("total",data.getJSONArray("stops").length());
      if(!data.isNull("base"))result.put("revision",data.getString("base"));
     }
     break;
    }
    case "discardBackup":{
     if(!manager||!editable)throw new IOException();
     String id=data.getString("id");
     if(read(this,id).getString("op").equals(data.getString("op")))file(this,id).delete();
     break;
    }
    case "publish":
     if(!manager||!editable)throw new IOException();
     result=Store.api("publish",data,db.token());break;
    case "close":runOnUiThread(()->{setResult(RESULT_OK);finish();});return;
    case "link":case "copy":case "send":case "jpeg":case "json":{
     String text=data.optString("text");
     byte[] bytes=null;Uri uri=null;
     if(op.equals("json"))bytes=text.getBytes("UTF-8");
     if(op.equals("send")||op.equals("jpeg")){
      String base=data.getString("image");
      if(!base.startsWith("data:image/jpeg;base64,/9j/")||base.length()>8500000)throw new IOException();
      bytes=android.util.Base64.decode(base.substring(base.indexOf(',')+1),android.util.Base64.DEFAULT);
      if(op.equals("send")){
       String name=Store.uuid()+".jpg";
       try(FileOutputStream stream=new FileOutputStream(new File(getCacheDir(),name))){stream.write(bytes);}
       uri=Uri.parse("content://"+getPackageName()+".photos/"+name);
      }
     }
     final byte[] output=bytes;final Uri attachment=uri;
     runOnUiThread(()->deliver(op,text,output,attachment));break;
    }
    default:throw new IOException();
   }
   reply(seq,result);
  }catch(Exception e){try{reply(seq,new JSONObject().put("error",503));}catch(Exception ignored){}}
 }
 void deliver(String op,String text,byte[] bytes,Uri uri){
  if(dead)return;
  try{
   if(op.equals("copy")){
    getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("پرسه",text));toast("کپی شد");return;
   }
   if(op.equals("jpeg")||op.equals("json")){
    export=bytes;boolean photo=op.equals("jpeg");
    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
     .setType(photo?"image/jpeg":"application/json").putExtra(Intent.EXTRA_TITLE,photo?"Parseh.jpg":"Parseh.json"),5);return;
   }
   Intent send=new Intent(Intent.ACTION_SEND).setType(uri==null?"text/plain":"image/jpeg").putExtra(Intent.EXTRA_TEXT,text);
   if(uri!=null){
    send.putExtra(Intent.EXTRA_STREAM,uri);send.setClipData(ClipData.newRawUri("پرسه",uri));send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
   }
   startActivity(Intent.createChooser(send,"اشتراک‌گذاری"));
  }catch(Exception e){toast("ارسال یا ذخیره ممکن نشد.");}
 }
 void toast(String msg){Toast.makeText(this,msg,Toast.LENGTH_SHORT).show();}
 protected void onActivityResult(int req,int code,Intent result){
  super.onActivityResult(req,code,result);
  if(req==4&&picker!=null){
   ArrayList<Uri> files=new ArrayList<>();
   if(code==RESULT_OK&&result!=null){
    if(result.getClipData()!=null){ClipData c=result.getClipData();for(int i=0;i<c.getItemCount();i++)files.add(c.getItemAt(i).getUri());}
    else if(result.getData()!=null)files.add(result.getData());
   }
   files.removeIf(u->u==null||!"content".equals(u.getScheme())||(getPackageName()+".photos").equals(u.getAuthority()));
   picker.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));picker=null;
  }
  if(req==5){
   final byte[] data=export;export=null;
   if(code==RESULT_OK&&result!=null&&result.getData()!=null&&"content".equals(result.getData().getScheme())&&data!=null){
    Store.io.execute(()->{
     try(OutputStream out=getContentResolver().openOutputStream(result.getData(),"wt")){out.write(data);runOnUiThread(()->toast("فایل ذخیره شد"));}
     catch(Exception e){runOnUiThread(()->toast("ذخیره انجام نشد"));}
    });
   }
  }
 }
 public void onBackPressed(){
  if(channel==null){finish();return;}
  web.evaluateJavascript("window.ParsehEditor&&ParsehEditor.back()",v->{if("null".equals(v))finish();});
 }
 protected void onDestroy(){
  dead=true;if(channel!=null)channel.close();if(picker!=null)picker.onReceiveValue(null);
  web.destroy();if(isFinishing()&&source!=null)new File(getCacheDir(),source).delete();super.onDestroy();
 }
}
