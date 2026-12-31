package dev.pages.parsehjournal;
import android.content.*;
import android.database.*;
import android.database.sqlite.*;
import android.app.job.*;
import android.location.Location;
import org.json.*;
import java.net.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.text.SimpleDateFormat;

final class Store extends SQLiteOpenHelper {
 static Store instance;
 static synchronized Store get(Context c){if(instance==null)instance=new Store(c.getApplicationContext());return instance;}
 final Context app;
 final SharedPreferences prefs;
 static final ExecutorService io=Executors.newSingleThreadExecutor();
 static volatile String status="";
 Store(Context c){super(c,"tracks.db",null,2);app=c;prefs=c.getSharedPreferences("private",0);}
 public void onCreate(SQLiteDatabase db){
  db.execSQL("CREATE TABLE trips(id TEXT PRIMARY KEY,name TEXT,remote TEXT,base TEXT,op TEXT,dirty INTEGER)");
  db.execSQL("CREATE TABLE events(id TEXT,t INTEGER,x REAL,y REAL,kind TEXT,title TEXT,note TEXT,photo TEXT)");
  db.execSQL("CREATE INDEX ix ON events(id)");
 }
 public void onUpgrade(SQLiteDatabase db,int a,int b){if(a<2){db.execSQL("ALTER TABLE events ADD COLUMN note TEXT");db.execSQL("ALTER TABLE events ADD COLUMN photo TEXT");}}
 static String uuid(){return UUID.randomUUID().toString();}
 static String clock(long t){return new SimpleDateFormat("HH:mm",Locale.US).format(new Date(t));}
 String token(){return prefs.getString("device","");}
 String create(String name){
  String id=uuid();
  getWritableDatabase().execSQL("INSERT INTO trips VALUES(?,?,?,NULL,?,0)",new Object[]{id,name,id,uuid()});
  prefs.edit().putString("last",id).apply();return id;
 }
 void append(String id,Location p,String kind,String title){
  attach(id,p,kind,title,"","",System.currentTimeMillis());
 }
 void attach(String id,Location p,String kind,String title,String note,String photo,long time){
  SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
  try{
   db.execSQL("INSERT INTO events VALUES(?,?,?,?,?,?,?,?)",new Object[]{id,time,p.getLatitude(),p.getLongitude(),kind,title,note,photo});
   db.execSQL("UPDATE trips SET dirty=1,op=? WHERE id=?",new Object[]{uuid(),id});
   db.setTransactionSuccessful();
  }finally{db.endTransaction();}
 }
 int pending(){return (int)DatabaseUtils.longForQuery(getReadableDatabase(),"SELECT count(*) FROM trips WHERE dirty=1",null);}
 ArrayList<double[]> line(String id){
  ArrayList<double[]> out=new ArrayList<>();
  try(Cursor c=getReadableDatabase().rawQuery("SELECT x,y,kind FROM events WHERE id=? AND kind!='mark' ORDER BY rowid",new String[]{id})){
   while(c.moveToNext())out.add(new double[]{c.getDouble(0),c.getDouble(1),c.getString(2).equals("gap")?1:0});
  }return out;
 }
 static JSONObject stop(double x,double y,long t,String title,String mode)throws Exception{
  return new JSONObject().put("title",title).put("lat",x).put("lng",y).put("time",clock(t)).put("mode",mode).put("photos",new JSONArray()).put("notes","").put("spots",new JSONArray()).put("path",new JSONArray());
 }
 JSONArray route(String id)throws Exception{
  JSONArray stops=new JSONArray(),path=new JSONArray(),spots=new JSONArray();
  JSONObject end=null;
  try(Cursor c=getReadableDatabase().rawQuery("SELECT t,x,y,kind,title,note,photo FROM events WHERE id=? ORDER BY rowid",new String[]{id})){
   while(c.moveToNext()){
    long t=c.getLong(0);double x=c.getDouble(1),y=c.getDouble(2);String kind=c.getString(3),title=c.getString(4);
    if(kind.equals("mark")){
     JSONArray photos=new JSONArray();
     if(!c.isNull(6)&&!c.getString(6).isEmpty())photos.put(c.getString(6));
     String note=c.isNull(5)||c.getString(5).isEmpty()?"":" · "+c.getString(5);
     spots.put(new JSONObject().put("title",title).put("lat",x).put("lng",y).put("notes",clock(t)+note).put("photos",photos));continue;
    }
    if(stops.length()==0||kind.equals("gap")||end!=null&&!end.getString("mode").equals(title)){
     if(end!=null){stops.put(end.put("path",path).put("spots",spots).put("title",kind.equals("gap")?"پیش از وقفه":"تغییر وسیله"));end=null;}
     else if(stops.length()>0)stops.getJSONObject(stops.length()-1).put("spots",spots);
     spots=new JSONArray();path=new JSONArray();
     if(stops.length()==0||kind.equals("gap")){
      stops.put(stop(x,y,t,stops.length()==0?"شروع":"ادامه پس از وقفه",title));continue;
     }
    }
    path.put(new JSONArray().put(x).put(y));end=stop(x,y,t,"آخرین نقطه",title);
   }
  }
  if(end!=null)stops.put(end.put("path",path).put("spots",spots));
  else if(stops.length()>0)stops.getJSONObject(stops.length()-1).put("spots",spots);
  return stops;
 }
 static JSONObject api(String path,JSONObject body,String token)throws Exception{
  HttpURLConnection c=(HttpURLConnection)new URL("https://parseh-journal.pages.dev/api/"+path).openConnection();
  c.setConnectTimeout(15000);c.setReadTimeout(30000);c.setInstanceFollowRedirects(false);
  c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
  if(!token.isEmpty())c.setRequestProperty("Authorization","Bearer "+token);
  try{
   byte[] data=body.toString().getBytes("UTF-8");c.setFixedLengthStreamingMode(data.length);
   try(OutputStream os=c.getOutputStream()){os.write(data);}
   int code=c.getResponseCode();
   if(code!=200)return new JSONObject().put("error",code);
   try(BufferedReader br=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){String line=br.readLine();return line.startsWith("[")?new JSONObject().put("items",new JSONArray(line)):new JSONObject(line);}
  }finally{c.disconnect();}
 }
 void pair(String code){
  io.execute(()->{try{
   JSONObject reply=api("phone-link",new JSONObject().put("code",code),"");
   if(!reply.has("token")){status="کد اشتباه یا منقضی است";return;}
   prefs.edit().putString("device",reply.getString("token")).commit();status="گوشی متصل شد";sync();
  }catch(Exception e){status="اتصال برقرار نشد. اینترنت را بررسی کن.";}});
 }
 void schedule(){
  if(token().isEmpty()||pending()==0)return;
  JobScheduler j=app.getSystemService(JobScheduler.class);
  if(j.getPendingJob(71)==null)j.schedule(new JobInfo.Builder(71,new ComponentName(app,Retry.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setMinimumLatency(45000).build());
 }
 void send(){schedule();io.execute(()->sync());}
 boolean sync(){
  String secret=token();if(secret.isEmpty())return false;
  SQLiteDatabase db=getWritableDatabase();
  try(Cursor c=db.rawQuery("SELECT id,name,remote,base,op FROM trips WHERE dirty=1 ORDER BY rowid DESC",null)){
   while(c.moveToNext()){
    String id=c.getString(0),name=c.getString(1),remote=c.getString(2),base=c.getString(3),op=c.getString(4);
    JSONObject data=new JSONObject().put("id",remote).put("name",name).put("base",base).put("op",op).put("stops",route(id));
    status="در حال همگام‌سازی…";
    JSONObject r=api("phone-save",data,secret);
    if(r.optInt("error")==409){
     db.execSQL("UPDATE trips SET remote=?,base=NULL,op=? WHERE id=?",new Object[]{uuid(),uuid(),id});
     status="نسخهٔ جدا در نوبت ذخیره است";return true;
    }
    if(!op.equals(r.optString("revision"))){
     status=r.optInt("error")==403?"اتصال را دوباره انجام بده":"ارسال ناموفق · ذخیره روی گوشی";return true;
    }
    db.execSQL("UPDATE trips SET base=?,dirty=CASE WHEN op=? THEN 0 ELSE 1 END WHERE id=?",new Object[]{op,op,id});
    status="ذخیرهٔ ابری · "+clock(System.currentTimeMillis());
   }
  }catch(Exception e){status="آفلاین · مسیر روی گوشی ذخیره شد";return true;}
  return pending()>0;
 }
}
