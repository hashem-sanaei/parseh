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
 Store store;LinearLayout body;TextView stats,state,cloud,playing;Button toggle,music,spot,connect;
 EditText name;RouteMap trace;ArrayList<double[]> points=new ArrayList<>();int mode=0;String[] modes={"walk","snapp","metro","bus"};
 Handler h=new Handler(Looper.getMainLooper());
 int px(int dp){return Math.round(dp*getResources().getDisplayMetrics().density);}
 GradientDrawable bg(int c){GradientDrawable d=new GradientDrawable();d.setColor(c);d.setCornerRadius(px(16));return d;}
 <T extends View>T add(T v,int height){
  LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,height>0?px(height):-2);lp.topMargin=px(9);body.addView(v,lp);return v;
 }
 TextView text(String s,int size){
  TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(ink);t.setGravity(Gravity.RIGHT);t.setTextDirection(View.TEXT_DIRECTION_RTL);return add(t,0);
 }
 Button button(String s,View.OnClickListener l){
  Button b=new Button(this);b.setText(s);b.setOnClickListener(l);b.setTextSize(16);b.setBackground(bg(0xffdbece4));b.setTextColor(pine);return add(b,52);
 }
 void note(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 boolean enabled(){return Build.VERSION.SDK_INT<27?android.provider.Settings.Secure.getString(getContentResolver(),"enabled_notification_listeners")!=null&&android.provider.Settings.Secure.getString(getContentResolver(),"enabled_notification_listeners").contains(getPackageName()+"/"):getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(new ComponentName(this,Music.class));}
 public void onCreate(Bundle b){
  super.onCreate(b);store=Store.get(this);
  ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(0xfff8f6ed);
  body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);body.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
  body.setPadding(px(19),px(8),px(19),px(30));scroll.addView(body);setContentView(scroll);
  scroll.setOnApplyWindowInsetsListener((v,i)->{
   v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;
  });
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
  text("پرسه  /  ضبط مسیر",25).setTypeface(Typeface.DEFAULT_BOLD);
  state=text("",14);
  button("سفرهای من  ·  خصوصی و عمومی",v->startActivity(new Intent(this,Trips.class)));
  trace=add(new RouteMap(this),245);
  stats=text("",19);stats.setGravity(Gravity.CENTER);stats.setTypeface(Typeface.DEFAULT_BOLD);
  name=add(new EditText(this),50);name.setSingleLine();name.setHint("نام مسیر تازه");name.setTextColor(ink);name.setBackground(bg(Color.WHITE));name.setPadding(px(14),0,px(14),0);
  if(Recorder.live!=null)mode=Math.max(0,Arrays.asList(modes).indexOf(Recorder.live.mode));
  Spinner how=add(new Spinner(this),44);
  how.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"پیاده‌روی","ماشین / اسنپ","مترو","اتوبوس"}));
  how.setSelection(mode);
  how.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){
   public void onItemSelected(AdapterView<?> a,View v,int i,long id){mode=i;if(Recorder.live!=null)Recorder.live.mode=modes[i];}
   public void onNothingSelected(AdapterView<?> a){}
  });
  toggle=button("شروع ضبط",v->{if(Recorder.live!=null)stopService(new Intent(this,Recorder.class));else start();});
  toggle.setTextColor(Color.WHITE);
  spot=button("＋ عکس یا یادداشت در این نقطه",v->startActivity(Memo.intent(this,false)));
  button("افزودن ویجت پرسه",v->Widget.pin(this));
  Spinner delay=add(new Spinner(this),45);
  delay.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"پیشنهاد توقف پس از ۲ دقیقه","پیشنهاد توقف پس از ۵ دقیقه","پیشنهاد توقف پس از ۱۰ دقیقه"}));
  delay.setSelection(store.prefs.getInt("delay",0));
  delay.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){
   public void onItemSelected(AdapterView<?> a,View v,int i,long id){store.prefs.edit().putInt("delay",i).apply();}
   public void onNothingSelected(AdapterView<?> a){}
  });
  playing=text("",15);
  music=button("موسیقی",v->{
   if(enabled()&&store.prefs.getBoolean("music",false)){
    store.prefs.edit().putBoolean("music",false).apply();if(Recorder.live!=null)Recorder.live.detach();note("ثبت موسیقی خاموش شد");return;
   }
   new AlertDialog.Builder(this).setTitle("ثبت پخش Spotify").setMessage("اندروید برای شناسایی پخش فعال، دسترسی گستردهٔ اعلان‌ها را می‌خواهد. پرسه متن اعلان‌ها را نمی‌خواند. فقط هنگام ضبط، نام آهنگ و خواننده را همراه زمان و نقطهٔ مسیر ثبت می‌کند. برای لغو مجوز از تنظیمات دسترسی اعلان‌ها استفاده کن.").setPositiveButton("فعال‌سازی",(d,i)->{
    store.prefs.edit().putBoolean("music",true).apply();
    if(!enabled())try{startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));}catch(Exception ex){note("دسترسی اعلان‌ها را در تنظیمات اندروید فعال کن");}
   }).setNegativeButton("لغو",null).show();
  });
  text("همگام‌سازی خصوصی",19).setTypeface(Typeface.DEFAULT_BOLD);
  cloud=text("",14);
  connect=button("اتصال",v->{
   EditText code=new EditText(this);code.setSingleLine();code.setHint("کد یک‌بارمصرف");code.setInputType(129);code.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
   new AlertDialog.Builder(this).setTitle("اتصال گوشی").setMessage("در مینی‌اپ تلگرام، بالای صفحه «اندروید» و سپس «ساخت کد» را بزن. با اتصال، تمام مسیرهای محلی در صف، شامل موقعیت و موسیقی، به پیش‌نویس خصوصی کلودفلر فرستاده می‌شوند.").setView(code).setPositiveButton("اتصال و ارسال",(d,i)->{
    Store.status="در حال اتصال…";store.pair(code.getText().toString().trim());
   }).setNegativeButton("لغو",null).show();
  });
  button("همگام‌سازی اکنون",v->{if(store.token().isEmpty())note("ابتدا گوشی را متصل کن");else store.send();});
  button("آرشیو آفلاین گوشی",v->history());
  text("با شروع ضبط، موقعیت حتی با صفحهٔ خاموش تا زمان توقف در گوشی ثبت می‌شود. اگر متصل باشی، مسیر خودکار به پنل خصوصی‌ات می‌رود. برای حذف دسترسی گوشی از پنل تلگرام استفاده کن.",13);
  points=store.line(store.prefs.getString("last",""));
  if(!store.token().isEmpty())store.send();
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
  String title=name.getText().toString().trim();
  if(title.isEmpty())title="پرسه · "+new java.text.SimpleDateFormat("yyyy/MM/dd HH:mm",Locale.US).format(new Date());
  startForegroundService(new Intent(this,Recorder.class).putExtra("title",title.substring(0,Math.min(65,title.length()))).putExtra("mode",modes[mode]));
 }
 public void onRequestPermissionsResult(int req,String[] perms,int[] result){if(allowed())start();else note("مکان دقیق و نمایش اعلان ضبط را در تنظیمات فعال کن");}
 final Runnable refresh=new Runnable(){public void run(){
  Recorder r=Recorder.live;boolean on=r!=null;name.setEnabled(!on);
  toggle.setText(on?"پایان ضبط":"شروع ضبط");toggle.setBackground(bg(on?orange:pine));
  spot.setEnabled(on&&r.fix!=null&&System.currentTimeMillis()-r.lastFix<30000);
  if(on)points=r.line;else if(store.prefs.getString("last","").isEmpty())points.clear();
  trace.show(store,store.prefs.getString("last",""),points);
  state.setText(on?"● ضبط روشن  ·  "+r.message:"ضبط خاموش  ·  آخرین مسیر روی گوشی");
  long seconds=on?(System.currentTimeMillis()-r.started)/1000:0;
  stats.setText(on?String.format(Locale.US,"%.2f km    ·    %02d:%02d    ·    ♫ %d",r.meters/1000,seconds/60,seconds%60,r.tracks):points.size()+" نقطه");
  boolean active=enabled()&&store.prefs.getBoolean("music",false);
  music.setText(active?"خاموش کردن ثبت موسیقی":"فعال کردن ثبت Spotify");
  playing.setText(active?(on&&!r.song.isEmpty()?"♫ "+r.song:"آمادهٔ شناسایی اسپاتیفای"):"ثبت خودکار آهنگ خاموش است");
  connect.setText(store.token().isEmpty()?"اتصال به پنل پرسه":"اتصال دوباره با کد تازه");
  cloud.setText((store.token().isEmpty()?"محلی":"اتصال تنظیم شده")+" · "+store.pending()+" مسیر در صف\n"+Store.status);
  h.postDelayed(this,1200);
 }};
 protected void onResume(){super.onResume();Widget.refresh(this);h.post(refresh);}
 protected void onPause(){h.removeCallbacks(refresh);super.onPause();}
}
