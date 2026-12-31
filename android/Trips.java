package dev.pages.parsehjournal;
import android.app.*;
import android.os.*;
import android.content.*;
import android.widget.*;
import android.view.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.database.*;
import android.database.sqlite.*;
import org.json.*;
import java.util.*;
import java.io.*;
import java.net.*;

public final class Trips extends Activity {
 Store db;LinearLayout body;ScrollView scroll;int epoch;boolean detail=false,busy=false;
 final int pine=0xff123f38,red=0xff97351e;
 int dp(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
 void put(View v,int height){
  LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,height>0?dp(height):-2);p.topMargin=dp(10);body.addView(v,p);
 }
 TextView text(String s,int size){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(pine);t.setTextDirection(View.TEXT_DIRECTION_RTL);put(t,0);return t;}
 Button btn(String s,Runnable action){
  Button b=new Button(this);b.setText(s);b.setTextSize(15);b.setTextColor(pine);
  GradientDrawable bg=new GradientDrawable();bg.setColor(0xffdfede5);bg.setCornerRadius(dp(14));b.setBackground(bg);
  b.setOnClickListener(v->{if(!busy)action.run();});put(b,0);return b;
 }
 int filter=0;
 void makeTrip(boolean manager){
  EditText title=new EditText(this);title.setHint("نام مسیر");title.setSingleLine();
  title.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(65)});
  new AlertDialog.Builder(this).setTitle("ساخت دستی مسیر").setView(title)
   .setMessage(manager?"تا وقتی منتشر نکنی، سفر خصوصی می‌ماند.":"این مسیر خصوصی روی همین گوشی ذخیره می‌شود.")
   .setPositiveButton("انتخاب روی نقشه",(d,k)->{
    String name=title.getText().toString().trim();
    try{Editor.launch(this,new JSONObject().put("id",Store.uuid()).put("name",name.isEmpty()?"مسیر تازه":name).put("fresh",true),manager,true);}
    catch(Exception e){fail("ساخت سفر ممکن نشد.");}
   }).setNegativeButton("لغو",null).show();
 }
 protected void onActivityResult(int req,int code,Intent result){
  super.onActivityResult(req,code,result);if(req==72){filter=0;load();}
 }
 void studio(Trip t,JSONArray rows,boolean edit){
  boolean copy=t.data==null&&!t.manual;
  boolean draft=edit&&t.manager&&t.data!=null&&t.visible&&!t.data.optString("revision").isEmpty();
  if(draft){
   Store.io.execute(()->{
    try{
     JSONObject fresh=request(new JSONObject(t.data.toString()).put("draft",true),"view");
     Editor.launch(this,fresh,true,true);
    }catch(Exception e){runOnUiThread(()->fail("پیش‌نویس تغییر کرده یا در دسترس نیست. فهرست را تازه کن."));}
   });return;
  }
  try{
   JSONObject item=new JSONObject().put("id",copy?Store.uuid():t.id).put("name",t.name).put("stops",rows)
    .put("visible",t.data!=null&&t.visible).put("posterOnly",!edit).put("copy",copy&&edit)
    .put("revision",t.manual?t.base:t.data==null?"":t.data.optString("revision"));
   if(t.manual&&t.manager&&edit)item.put("retry",true);
   Editor.launch(this,item,t.manager,edit);
  }catch(Exception e){fail("باز کردن سفر ممکن نشد.");}
 }
 Button chip(String title,Runnable action){
  Button b=new Button(this);b.setText(title);b.setTextSize(15);b.setTextColor(pine);b.setMinWidth(0);b.setMinimumWidth(0);
  b.setPadding(dp(4),0,dp(4),0);b.setOnClickListener(v->{if(!busy)action.run();});tint(b,0xffeff4ee);return b;
 }
 void tint(View b,int color){
  GradientDrawable bg=new GradientDrawable();bg.setColor(color);bg.setCornerRadius(dp(15));b.setBackground(bg);
 }
 LinearLayout row(){
  LinearLayout l=new LinearLayout(this);l.setGravity(Gravity.CENTER_VERTICAL);put(l,52);return l;
 }
 void reset(String name,boolean inside){
  detail=inside;body.removeAllViews();scroll.scrollTo(0,0);
  LinearLayout bar=row();
  TextView title=new TextView(this);title.setText(name);title.setTextSize(22);title.setTypeface(Typeface.DEFAULT_BOLD);title.setTextColor(pine);title.setSingleLine();title.setEllipsize(android.text.TextUtils.TruncateAt.END);
  bar.addView(title,new LinearLayout.LayoutParams(0,-2,1));
  if(!inside){
   Button reload=chip("↻",this::load);reload.setTextSize(23);reload.setContentDescription("تازه‌سازی");
   bar.addView(reload,dp(48),dp(48));bar.addView(new View(this),dp(10),1);
  }
  Button back=chip(inside?"→":"×",this::onBackPressed);back.setTextSize(25);back.setContentDescription(inside?"بازگشت به سفرها":"بازگشت به ضبط");
  bar.addView(back,dp(48),dp(48));
 }
 void listing(Collection<Trip> items,boolean allowed){
  reset("سفرها",false);
  Button add=btn("＋  ساخت دستی مسیر",()->makeTrip(allowed));tint(add,pine);add.setTextColor(Color.WHITE);add.setMinHeight(dp(54));
  LinearLayout tabs=row();tint(tabs,0xffedf2ee);tabs.setPadding(dp(4),dp(4),dp(4),dp(4));
  String[] names={"همه","خصوصی","عمومی"};
  for(int i=0;i<3;i++){
   final int k=i;
   Button b=chip(names[i],()->{filter=k;listing(items,allowed);});
   b.setSelected(i==filter);tint(b,i==filter?Color.WHITE:0xffedf2ee);
   if(i==filter)b.setTypeface(Typeface.DEFAULT_BOLD);
   tabs.addView(b,new LinearLayout.LayoutParams(0,-1,1));
  }
  int visible=0;
  for(Trip t:items){
   boolean pub=t.data!=null&&t.visible;
   if((filter==1&&pub)||(filter==2&&!pub))continue;
   visible++;
   LinearLayout entry=new LinearLayout(this);entry.setGravity(Gravity.CENTER_VERTICAL);
   entry.setClickable(true);entry.setFocusable(true);entry.setOnClickListener(v->{if(!busy)view(t);});
   entry.setPadding(dp(6),dp(9),dp(6),dp(9));put(entry,0);
   LinearLayout labels=new LinearLayout(this);labels.setOrientation(LinearLayout.VERTICAL);
   TextView name=new TextView(this);name.setText(t.name);name.setTextSize(17);name.setTextColor(pine);name.setTypeface(Typeface.DEFAULT_BOLD);
   TextView meta=new TextView(this);meta.setTextSize(13);meta.setTextColor(0xff526962);
   meta.setText(t.label()+(t.local!=null&&t.data!=null?" · روی گوشی هم هست":"")+(t.dirty?" · در صف":""));
   labels.addView(name);labels.addView(meta);entry.addView(labels,new LinearLayout.LayoutParams(0,-2,1));
   TextView arrow=new TextView(this);arrow.setText("‹");arrow.setTextSize(24);arrow.setTextColor(pine);entry.addView(arrow);
   View line=new View(this);line.setBackgroundColor(0xffdde6df);put(line,1);
  }
  if(visible==0)text("سفری در این بخش نیست.",16);
  if(!allowed)text("برای مدیریت سفرهای ابری در مینی‌اپ، از تنظیمات ← اتصال گوشی اندروید، مدیریت سفرها را فعال کن و فهرست را تازه کن.",14);
 }
 public void onCreate(Bundle b){
  super.onCreate(b);db=Store.get(this);scroll=new ScrollView(this);body=new LinearLayout(this);
  body.setOrientation(LinearLayout.VERTICAL);body.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
  body.setPadding(dp(17),dp(18),dp(17),dp(44));scroll.setBackgroundColor(0xfffffefa);scroll.addView(body);setContentView(scroll);load();
 }
 public void onBackPressed(){if(busy)return;if(detail)load();else finish();}
 void fail(String message){Toast.makeText(this,message,Toast.LENGTH_LONG).show();}
 static class Trip{
  String id,name,local,base;JSONObject data;boolean visible,dirty,manager,manual;
  Trip(JSONObject d,boolean manager){
   data=d;this.manager=manager;id=d.optString("id");name=d.optString("name");visible=d.optBoolean("visible",true);
  }
  String label(){return manual?"پیش‌نویس روی گوشی":data==null?"روی گوشی":visible?"عمومی":"خصوصی";}
 }
 JSONObject request(JSONObject data,String action)throws Exception{
  JSONObject copy=new JSONObject(data.toString()).put("action",action);
  if(!action.equals("view")&&!action.equals("list"))copy.put("confirm",true);
  return Store.api("trips",copy,db.token());
 }
 static JSONArray read(String url)throws Exception{
  HttpURLConnection c=(HttpURLConnection)new URL("https://parseh-journal.pages.dev/api/"+url).openConnection();
  c.setConnectTimeout(10000);c.setReadTimeout(25000);
  try(BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){
   StringBuilder s=new StringBuilder();String line;while((line=r.readLine())!=null)s.append(line);return new JSONArray(s.toString());
  }finally{c.disconnect();}
 }
 void load(){
  int version=++epoch;reset("سفرها",false);text("دریافت فهرست…",15);
  if(db.token().isEmpty())btn("＋  ساخت دستی مسیر",()->makeTrip(false));
  Store.io.execute(()->{
   LinkedHashMap<String,Trip> items=new LinkedHashMap<>();boolean manager=false;
   try{
    JSONArray rows=null;
    if(!db.token().isEmpty())try{rows=request(new JSONObject(),"list").optJSONArray("items");}catch(IOException ignored){}
    manager=rows!=null;
    if(rows==null)rows=read("posts");
    for(int i=0;i<rows.length();i++){
     JSONObject row=rows.getJSONObject(i);if(!manager&&row.optLong("date")==0)continue;
     Trip t=new Trip(row,manager);items.put(t.id,t);
    }
   }catch(Exception ignored){}
   try(Cursor c=db.getReadableDatabase().rawQuery("SELECT id,remote,name,dirty FROM trips WHERE EXISTS(SELECT 1 FROM events WHERE events.id=trips.id) ORDER BY rowid DESC",null)){
    while(c.moveToNext()){
     String id=c.getString(1);
     Trip t=items.get(id);
     if(t==null){t=new Trip(new JSONObject(),false);t.data=null;t.id=id;t.name=c.getString(2);items.put(id,t);}
     t.local=c.getString(0);t.dirty=c.getInt(3)==1;
    }
   }
   File[] manualFiles=getDir("manual",0).listFiles((dir,name)->name.endsWith(".json"));
   if(manualFiles!=null)for(File f:manualFiles)try{
    String id=f.getName().substring(0,f.getName().length()-5);
    JSONObject d=Editor.read(this,id);
    Trip t=new Trip(d,manager);t.manual=true;t.data=null;t.visible=false;
    t.base=d.isNull("base")?"":d.optString("base");
    items.put("local:"+id,t);
   }catch(Exception ignored){}
   boolean allowed=manager;
   runOnUiThread(()->{
    if(isFinishing()||version!=epoch)return;
    listing(items.values(),allowed);
   });
  });
 }
 void view(Trip t){
  int v=++epoch;reset(t.name,true);text("در حال دریافت مسیر…",15);
  Store.io.execute(()->{
   try{
    JSONArray rows;
    if(t.manual)rows=Editor.read(this,t.id).getJSONArray("stops");
    else if(t.data==null||t.dirty)rows=db.route(t.local);
    else if(t.manager)rows=request(t.data,"view").getJSONArray("stops");
    else rows=read("post?id="+t.id);
    boolean old=t.local!=null&&DatabaseUtils.longForQuery(db.getReadableDatabase(),"SELECT count(*) FROM events WHERE id=? AND note IS NULL",new String[]{t.local})>0;
    runOnUiThread(()->{if(v==epoch&&!isFinishing())display(t,rows,old);});
   }catch(Exception e){runOnUiThread(()->{if(v==epoch){fail("بارگیری ممکن نشد. اتصال را بررسی کن.");load();}});}
  });
 }
 void photos(JSONObject s){
  JSONArray a=s.optJSONArray("photos");if(a==null)return;
  for(int i=0;i<a.length();i++){
   String data=a.optString(i);
   if(data.startsWith("data:image/"))try{
    byte[] bytes=android.util.Base64.decode(data.substring(data.indexOf(',')+1),0);
    BitmapFactory.Options o=new BitmapFactory.Options();o.inSampleSize=4;
    ImageView photo=new ImageView(this);photo.setImageBitmap(BitmapFactory.decodeByteArray(bytes,0,bytes.length,o));put(photo,156);
   }catch(Exception ignored){}
  }
 }
 void display(Trip t,JSONArray rows,boolean old){
  reset(t.name,true);text(t.label()+" · "+rows.length()+" توقف",15);
  RouteMap map=new RouteMap(this);put(map,265);
  try{map.display(rows,old);}catch(Exception e){fail("نقشه در دسترس نیست");}
  if(t.local!=null&&Recorder.live!=null&&t.local.equals(Recorder.live.id))text("برای مدیریت این سفر، ضبط را تمام کن.",14);
  else if(t.dirty&&t.data!=null)text("ابتدا همگام‌سازی را کامل کن.",14);
  else{
   LinearLayout actions=row();
   if(t.manager||t.manual||t.local!=null){
    String label=t.data==null&&!t.manual?"ویرایش یک کپی":t.visible&&t.data!=null&&!t.data.optString("revision").isEmpty()?"ویرایش پیش‌نویس":"ویرایش سفر";
    Button edit=chip(label,()->studio(t,rows,true));tint(edit,pine);edit.setTextColor(Color.WHITE);
    actions.addView(edit,new LinearLayout.LayoutParams(0,-1,1));actions.addView(new View(this),dp(8),1);
   }
   actions.addView(chip("پوستر و اشتراک",()->studio(t,rows,false)),new LinearLayout.LayoutParams(0,-1,1));
   if(t.manual){
    btn("حذف پیش‌نویس گوشی",()->new AlertDialog.Builder(this).setMessage("نسخهٔ ذخیره‌شده روی این گوشی حذف شود؟").setNegativeButton("لغو",null).setPositiveButton("حذف",(d,i)->{Editor.file(this,t.id).delete();load();}).show()).setTextColor(red);
   }else
   if(t.manager||t.local!=null)btn("مدیریت سفر  ···",()->{
    String[] choices=t.manager?new String[]{t.visible?"خصوصی کن":"عمومی کن","حذف سفر از حساب و این گوشی"}:new String[]{"حذف فقط از گوشی"};
    new AlertDialog.Builder(this).setTitle(t.name).setItems(choices,(d,index)->confirm(t,index==choices.length-1?"delete":t.visible?"private":"public")).setNegativeButton("بازگشت",null).show();
   });
  }
  int n=0;
  for(int i=0;i<rows.length();i++){
   JSONObject s=rows.optJSONObject(i);if(s==null)continue;
   JSONArray spots=s.optJSONArray("spots");
   if(spots!=null)for(int j=0;j<spots.length();j++){
    JSONObject m=spots.optJSONObject(j);text((++n)+" · "+m.optString("title")+"\n"+m.optString("notes"),15);photos(m);
   }
   text(s.optString("time")+"  "+s.optString("title"),18).setTypeface(Typeface.DEFAULT_BOLD);
   if(!s.optString("notes").isEmpty())text(s.optString("notes"),15);photos(s);
  }
 }
 void confirm(Trip t,String action){
  String message=action.equals("public")?"همه می‌توانند مسیر دقیق، عکس‌ها، یادداشت‌ها و محل پخش موسیقی را ببینند. منتشر شود؟":
    action.equals("private")?"دسترسی عمومی قطع شود؟ فایل‌هایی که دیگران گرفته‌اند باقی می‌مانند.":
    t.manager?"این سفر و پیش‌نویس آن از حساب و این گوشی حذف شوند؟ این کار برگشت‌پذیر نیست.":"فقط نسخهٔ محلی و تغییرات ارسال‌نشده حذف شوند؟";
  new AlertDialog.Builder(this).setTitle(t.name).setMessage(message).setNegativeButton("لغو",null).setPositiveButton("تأیید",(dialog,which)->{
   if(busy)return;busy=true;
   Store.io.execute(()->{
    boolean ok=false;
    try{
     if(t.manager&&!request(t.data,action).optBoolean("ok"))throw new IOException();
     if(action.equals("delete")&&t.local!=null){
      SQLiteDatabase sql=db.getWritableDatabase();sql.beginTransaction();
      try{String[] arg={t.local};sql.delete("events","id=?",arg);sql.delete("trips","id=?",arg);sql.setTransactionSuccessful();}finally{sql.endTransaction();}
      if(db.prefs.getString("last","").equals(t.local))db.prefs.edit().remove("last").commit();
     }
     ok=true;
    }catch(Exception ignored){}
    boolean done=ok;runOnUiThread(()->{busy=false;if(!isFinishing()){fail(done?"انجام شد":"تغییر تأیید نشد. فهرست را بررسی کن.");load();}});
   });
  }).show();
 }
}
