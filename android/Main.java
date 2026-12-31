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
 EditText name;Trace trace;int mode=0;String[] modes={"walk","snapp","metro","bus"};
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
  trace=add(new Trace(),180);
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
  spot=button("＋ ثبت مینی‌اسپات",v->{
   Recorder r=Recorder.live;if(r==null||r.fix==null)return;
   android.location.Location point=r.fix;
   EditText input=new EditText(this);input.setHint("نام اینجا");
   new AlertDialog.Builder(this).setTitle("مینی‌اسپات").setView(input).setPositiveButton("ثبت",(d,i)->{
    String title=input.getText().toString().trim();if(!title.isEmpty()&&r==Recorder.live){r.mark(point,title);note("ثبت شد");}
   }).setNegativeButton("لغو",null).show();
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
  button("مسیرهای روی گوشی",v->history());
  text("با شروع ضبط، موقعیت حتی با صفحهٔ خاموش تا زمان توقف در گوشی ثبت می‌شود. اگر متصل باشی، مسیر خودکار به پنل خصوصی‌ات می‌رود. برای حذف دسترسی گوشی از پنل تلگرام استفاده کن.",13);
  trace.points=store.line(store.prefs.getString("last",""));
  if(!store.token().isEmpty())store.send();
 }
 void history(){
  ArrayList<String> ids=new ArrayList<>(),names=new ArrayList<>();
  try(android.database.Cursor c=store.getReadableDatabase().rawQuery("SELECT id,name,dirty,base FROM trips WHERE EXISTS(SELECT 1 FROM events WHERE events.id=trips.id) ORDER BY rowid DESC",null)){
   while(c.moveToNext()){ids.add(c.getString(0));names.add(c.getString(1)+(c.getInt(2)==1?" · در صف":" · ارسال شد"));}
  }
  if(ids.isEmpty()){note("هنوز نقطه‌ای ثبت نشده");return;}
  new AlertDialog.Builder(this).setTitle("مسیرها").setItems(names.toArray(new String[0]),(d,i)->{
   Trace preview=new Trace();preview.points=store.line(ids.get(i));preview.setMinimumHeight(px(250));
   StringBuilder marks=new StringBuilder();
   try(android.database.Cursor c=store.getReadableDatabase().rawQuery("SELECT t,title FROM events WHERE kind='mark' AND id=? ORDER BY rowid",new String[]{ids.get(i)})){
    while(c.moveToNext())marks.append(Store.clock(c.getLong(0))).append("  ").append(c.getString(1)).append("\n");
   }
   new AlertDialog.Builder(this).setTitle(names.get(i)).setView(preview).setMessage(marks.toString()).setPositiveButton("بستن",null).show();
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
  if(on)trace.points=r.line;
  trace.invalidate();
  state.setText(on?"● ضبط روشن  ·  "+r.message:"ضبط خاموش  ·  آخرین مسیر روی گوشی");
  long seconds=on?(System.currentTimeMillis()-r.started)/1000:0;
  stats.setText(on?String.format(Locale.US,"%.2f km    ·    %02d:%02d    ·    ♫ %d",r.meters/1000,seconds/60,seconds%60,r.tracks):trace.points.size()+" نقطه");
  boolean active=enabled()&&store.prefs.getBoolean("music",false);
  music.setText(active?"خاموش کردن ثبت موسیقی":"فعال کردن ثبت Spotify");
  playing.setText(active?(on&&!r.song.isEmpty()?"♫ "+r.song:"آمادهٔ شناسایی اسپاتیفای"):"ثبت خودکار آهنگ خاموش است");
  connect.setText(store.token().isEmpty()?"اتصال به پنل پرسه":"اتصال دوباره با کد تازه");
  cloud.setText((store.token().isEmpty()?"محلی":"اتصال تنظیم شده")+" · "+store.pending()+" مسیر در صف\n"+Store.status);
  h.postDelayed(this,1200);
 }};
 protected void onResume(){super.onResume();h.post(refresh);}
 protected void onPause(){h.removeCallbacks(refresh);super.onPause();}
 final class Trace extends View{
  ArrayList<double[]> points=new ArrayList<>();
  Trace(){super(Main.this);setBackground(bg(pine));}
  protected void onDraw(Canvas c){
   Paint p=new Paint(1);p.setStrokeWidth(px(1));p.setColor(0x1857deb9);
   for(int x=px(18);x<getWidth();x+=px(26))c.drawLine(x,0,x,getHeight(),p);
   for(int y=px(18);y<getHeight();y+=px(26))c.drawLine(0,y,getWidth(),y,p);
   if(points.isEmpty()){p.setTextAlign(Paint.Align.CENTER);p.setTextSize(px(16));p.setColor(Color.WHITE);c.drawText("رد مسیر اینجا رسم می‌شود",getWidth()/2,getHeight()/2,p);return;}
   double sx=181,sy=91,ex=-181,ey=-91,k=Math.cos(Math.toRadians(points.get(0)[0]));
   for(double[] q:points){sx=Math.min(sx,q[1]);sy=Math.min(sy,q[0]);ex=Math.max(ex,q[1]);ey=Math.max(ey,q[0]);}
   double scale=Math.min((getWidth()-px(44))/Math.max(.0001,(ex-sx)*k),(getHeight()-px(44))/Math.max(.0001,ey-sy));
   float x=0,y=0;boolean first=true;p.setStrokeWidth(px(4));p.setStrokeCap(Paint.Cap.ROUND);
   for(double[] q:points){
    float a=(float)(getWidth()/2+(q[1]-(sx+ex)/2)*scale*k),b=(float)(getHeight()/2-(q[0]-(sy+ey)/2)*scale);
    p.setColor(0xffb1f2d4);if(!first&&q[2]==0)c.drawLine(x,y,a,b,p);else c.drawCircle(a,b,px(6),p);
    first=false;x=a;y=b;
   }
   p.setColor(0xffff9268);c.drawCircle(x,y,px(8),p);
  }
 }
}
