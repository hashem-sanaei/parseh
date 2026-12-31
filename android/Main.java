package dev.pages.parsehjournal;
import android.app.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.content.*;
import android.content.pm.*;
import android.provider.Settings;
import android.location.LocationManager;
import java.util.*;
import static android.Manifest.permission.*;

public final class Main extends Activity{
 final int pine=0xff103c36,ink=0xff173f38,orange=0xffa53e23;
 Store store;RouteMap trace;int mode=0;String[] modes={"walk","snapp","metro","bus"};
 String tripName="";boolean wasLive=false;
 Handler h=new Handler(Looper.getMainLooper());
 int px(int dp){return Math.round(dp*getResources().getDisplayMetrics().density);}
 void note(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 boolean enabled(){return Build.VERSION.SDK_INT<27?android.provider.Settings.Secure.getString(getContentResolver(),"enabled_notification_listeners")!=null&&android.provider.Settings.Secure.getString(getContentResolver(),"enabled_notification_listeners").contains(getPackageName()+"/"):getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(new ComponentName(this,Music.class));}
 public void onCreate(Bundle b){
  super.onCreate(b);store=Store.get(this);
  FrameLayout root=new FrameLayout(this);root.setBackgroundColor(0xfffffefa);
  trace=new RouteMap(this,true);root.addView(trace,new FrameLayout.LayoutParams(-1,-1));
  root.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
  setContentView(root);
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  if(b!=null){tripName=b.getString("name","");mode=b.getInt("mode",0);}
  if(Recorder.live!=null)mode=Math.max(0,Arrays.asList(modes).indexOf(Recorder.live.mode));
  if(!store.token().isEmpty())store.send();
 }
 protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);b.putString("name",tripName);b.putInt("mode",mode);}
 public void onBackPressed(){
  trace.evaluateJavascript("window.exitSheet&&exitSheet()",value->{if(!"true".equals(value))moveTaskToBack(true);});
 }
 void command(String action){
  if(action==null||isFinishing())return;
  Recorder r=Recorder.live;
  int selected=Arrays.asList(modes).indexOf(action);
  if(selected>=0){mode=selected;if(r!=null)r.mode=action;refreshNow();return;}
  switch(action){
   case "toggle":
    if(r==null)start();
    else try{r.togglePause();}catch(SecurityException e){note("مجوز مکان را بررسی کن");}
    break;
   case "end":
    if(r!=null)new AlertDialog.Builder(this).setTitle("پایان ضبط؟").setMessage("مسیر به‌صورت خصوصی در سفرها می‌ماند.").setPositiveButton("ذخیره و پایان",(d,k)->{stopService(new Intent(this,Recorder.class));tripName="";note("ضبط پایان یافت");}).setNegativeButton("بازگشت",null).show();
    break;
   case "dismiss":
    if(r!=null){r.suggestion=false;r.notices.cancel(17);}break;
   case "notes":startActivity(Memo.intent(this,false));break;
   case "title":{
    EditText input=new EditText(this);input.setSingleLine();input.setText(tripName);input.setHint("نام مسیر");
    input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(65)});
    new AlertDialog.Builder(this).setTitle("نام مسیر").setView(input).setPositiveButton("ذخیره",(d,k)->{tripName=input.getText().toString().trim();refreshNow();}).setNegativeButton("لغو",null).show();break;
   }
   case "trips":startActivity(new Intent(this,Trips.class));break;
   case "widget":Widget.pin(this);break;
   case "music":changeMusic();break;
   case "connect":pair();break;
   case "delay":new AlertDialog.Builder(this).setTitle("پیشنهاد توقف").setSingleChoiceItems(new String[]{"۲ دقیقه","۵ دقیقه","۱۰ دقیقه"},store.prefs.getInt("delay",0),(d,k)->{store.prefs.edit().putInt("delay",k).apply();d.dismiss();refreshNow();}).show();break;
   case "archive":history();break;
   case "sync":if(store.token().isEmpty())note("ابتدا گوشی را متصل کن");else {store.send();note("همگام‌سازی درخواست شد");}break;
  }
  refreshNow();
 }
 void changeMusic(){
   if(enabled()&&store.prefs.getBoolean("music",false)){
    store.prefs.edit().putBoolean("music",false).apply();if(Recorder.live!=null)Recorder.live.detach();note("ثبت موسیقی خاموش شد");return;
   }
   new AlertDialog.Builder(this).setTitle("ثبت پخش Spotify").setMessage("اندروید برای شناسایی پخش فعال، دسترسی گستردهٔ اعلان‌ها را می‌خواهد. پرسه متن اعلان‌ها را نمی‌خواند. فقط هنگام ضبط، نام آهنگ و خواننده را همراه زمان و نقطهٔ مسیر ثبت می‌کند. برای لغو مجوز از تنظیمات دسترسی اعلان‌ها استفاده کن.").setPositiveButton("فعال‌سازی",(d,i)->{
    store.prefs.edit().putBoolean("music",true).apply();
    if(!enabled())try{startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));}catch(Exception ex){note("دسترسی اعلان‌ها را در تنظیمات اندروید فعال کن");}
   }).setNegativeButton("لغو",null).show();

 }
 void pair(){
   EditText code=new EditText(this);code.setSingleLine();code.setHint("کد یک‌بارمصرف");code.setInputType(129);code.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
   new AlertDialog.Builder(this).setTitle("اتصال گوشی").setMessage("در مینی‌اپ تلگرام، «تنظیمات» و «اتصال گوشی اندروید» و سپس «ساخت کد» را بزن. با اتصال، تمام مسیرهای محلی در صف، شامل موقعیت و موسیقی، به پیش‌نویس خصوصی کلودفلر فرستاده می‌شوند.").setView(code).setPositiveButton("اتصال و ارسال",(d,i)->{
    Store.status="در حال اتصال…";store.pair(code.getText().toString().trim());
   }).setNegativeButton("لغو",null).show();

 }
 void history(){
  ArrayList<String> ids=new ArrayList<>(),names=new ArrayList<>();
  try(android.database.Cursor c=store.getReadableDatabase().rawQuery("SELECT id,name,dirty,base FROM trips WHERE EXISTS(SELECT 1 FROM events WHERE events.id=trips.id) ORDER BY rowid DESC",null)){
   while(c.moveToNext()){ids.add(c.getString(0));names.add(c.getString(1)+(c.getInt(2)==1?" · در صف":" · ارسال شد"));}
  }
  if(ids.isEmpty()){note("هنوز نقطه‌ای ثبت نشده");return;}
  new AlertDialog.Builder(this).setTitle("مسیرها").setItems(names.toArray(new String[0]),(d,i)->{
   RouteMap preview=new RouteMap(this);preview.show(store,ids.get(i),store.line(ids.get(i)));preview.setMinimumHeight(px(280));
   LinearLayout list=new LinearLayout(this);list.setOrientation(LinearLayout.VERTICAL);int number=0;
   try(android.database.Cursor c=store.getReadableDatabase().rawQuery("SELECT t,title,note,photo FROM events WHERE kind='mark' AND id=? ORDER BY rowid",new String[]{ids.get(i)})){
    while(c.moveToNext()){
     TextView entry=new TextView(this);entry.setPadding(px(14),px(6),px(14),px(6));entry.setTextColor(ink);
     entry.setText((++number)+" · "+Store.clock(c.getLong(0))+"  "+c.getString(1)+(c.isNull(2)||c.getString(2).isEmpty()?"":"\n"+c.getString(2)));
     list.addView(entry);
     if(!c.isNull(3)&&!c.getString(3).isEmpty()){
      byte[] bytes=android.util.Base64.decode(c.getString(3).substring(23),android.util.Base64.DEFAULT);
      BitmapFactory.Options opt=new BitmapFactory.Options();opt.inSampleSize=4;
      ImageView photo=new ImageView(this);photo.setImageBitmap(BitmapFactory.decodeByteArray(bytes,0,bytes.length,opt));list.addView(photo,-1,px(110));
     }
    }
   }
   LinearLayout wrap=new LinearLayout(this);wrap.setOrientation(LinearLayout.VERTICAL);wrap.addView(preview,-1,px(290));

   ScrollView sc=new ScrollView(this);sc.addView(list);wrap.addView(sc,-1,px(145));
   new AlertDialog.Builder(this).setTitle(names.get(i)).setView(wrap).setPositiveButton("بستن",null).setOnDismissListener(x->preview.destroy()).show();
  }).show();
 }
 boolean allowed(){return checkSelfPermission(ACCESS_FINE_LOCATION)==0&&(Build.VERSION.SDK_INT<33||checkSelfPermission(POST_NOTIFICATIONS)==0);}
 void start(){
  if(!allowed()){
   requestPermissions(Build.VERSION.SDK_INT>=33?new String[]{ACCESS_FINE_LOCATION,ACCESS_COARSE_LOCATION,POST_NOTIFICATIONS}:new String[]{ACCESS_FINE_LOCATION,ACCESS_COARSE_LOCATION},8);return;
  }
  if(!getSystemService(LocationManager.class).isProviderEnabled("gps")){note("موقعیت گوشی را روشن کن");return;}
  String title=tripName;
  if(title.isEmpty())title="پرسه · "+new java.text.SimpleDateFormat("yyyy/MM/dd HH:mm",Locale.US).format(new Date());
  startForegroundService(new Intent(this,Recorder.class).putExtra("title",title.substring(0,Math.min(65,title.length()))).putExtra("mode",modes[mode]));
 }
 public void onRequestPermissionsResult(int req,String[] perms,int[] result){if(allowed())start();else note("مکان دقیق و نمایش اعلان ضبط را در تنظیمات فعال کن");}

 void refreshNow(){
  if(!trace.ready||isFinishing()||isDestroyed())return;
  Recorder r=Recorder.live;boolean on=r!=null;
  if(!on&&wasLive)tripName="";
  wasLive=on;
  if(on)trace.show(store,r.id,r.line);
  else if(!trace.lastId.equals("idle")){trace.lastId="idle";trace.evaluateJavascript("draw({points:[],songs:[]})",null);}
  long now=System.currentTimeMillis();
  String status=store.token().isEmpty()?"ذخیره روی گوشی":store.pending()>0?"در صف همگام‌سازی":Store.status.isEmpty()?"اتصال تنظیم شده":Store.status;
  try{
   org.json.JSONObject frame=new org.json.JSONObject().put("running",on).put("paused",on&&r.paused)
    .put("offer",on&&r.suggestion).put("ready",on&&r.fix!=null&&now-r.lastFix<45000).put("name",on?r.title:tripName).put("transport",on?r.mode:modes[mode])
    .put("seconds",on?((r.paused?r.pauseAt:now)-r.started)/1000:0).put("km",on?r.meters/1000:0)
    .put("accuracy",on&&r.fix!=null&&now-r.lastFix<30000?Math.round(r.fix.getAccuracy()):0)
    .put("cloud",status).put("connected",!store.token().isEmpty()).put("music",enabled()&&store.prefs.getBoolean("music",false))
    .put("track",on?r.song:"").put("count",on?r.tracks:0).put("delay",new int[]{2,5,10}[store.prefs.getInt("delay",0)])
    .put("signal",on?(now-r.lastFix>30000?"در انتظار GPS":"در حال ضبط"):"");
   trace.evaluateJavascript("window.nativeUpdate&&nativeUpdate("+frame.toString()+")",null);
  }catch(org.json.JSONException ignored){}
 }
 final Runnable refresh=new Runnable(){public void run(){refreshNow();h.postDelayed(this,1000);}};
 protected void onResume(){super.onResume();Widget.refresh(this);h.post(refresh);}
 protected void onPause(){h.removeCallbacks(refresh);super.onPause();}
 protected void onDestroy(){trace.destroy();super.onDestroy();}
}
