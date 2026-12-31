package dev.pages.parsehjournal;
import android.app.*;
import android.os.*;
import android.content.*;
import android.location.*;
import android.media.*;
import android.media.session.*;
import android.graphics.Color;
import java.util.*;

public final class Recorder extends Service implements LocationListener {
 static Recorder live;
 final Motion motion=new Motion();
 Store store;String title;boolean paused;long pauseAt;String id,mode="walk",song="",last="",message="در انتظار GPS",previousMode="";
 final Handler handler=new Handler(Looper.getMainLooper());
 final ArrayList<double[]> line=new ArrayList<>();
 long started,lastFix,anchorTime,lastUpload;float meters;int tracks;
 Location fix,previous,anchor;boolean offered,suggestion;
 NotificationManager notices;
 MediaController spotify;
 public IBinder onBind(Intent intent){return null;}
 PendingIntent act(String action){
  return PendingIntent.getService(this,0,new Intent(this,Recorder.class).setAction(action),PendingIntent.FLAG_IMMUTABLE);
 }
 Notification.Builder notification(String channel){
  return new Notification.Builder(this,channel).setSmallIcon(R.drawable.pin).setColor(Color.rgb(16,72,60))
   .setVisibility(Notification.VISIBILITY_PRIVATE)
   .setContentIntent(PendingIntent.getActivity(this,0,new Intent(this,Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE));
 }
 Notification ongoing(){
  Notification.Builder b=notification("route").setContentTitle(paused?"پرسه · ضبط در مکث":"پرسه · ضبط مسیر روشن است").setOngoing(true).setOnlyAlertOnce(true)
   .setContentText(String.format(Locale.US,"%.2f km",meters/1000)+"   ·   "+message);
  if(!paused&&fix!=null)b.addAction(new Notification.Action.Builder(null,"ثبت یادداشت",Memo.action(this,false)).build())
   .addAction(new Notification.Action.Builder(null,"عکس",Memo.action(this,true)).build());
  return b.addAction(new Notification.Action.Builder(null,"پایان ضبط",act("stop")).build()).build();
 }
 public int onStartCommand(Intent intent,int flags,int startId){
  String action=intent==null?"":intent.getAction();
  if("stop".equals(action)){stopSelf();return START_NOT_STICKY;}
  if("spot".equals(action)){if(live!=null&&anchor!=null)mark(anchor,"توقف در مسیر");if(notices!=null)notices.cancel(17);if(live==null)stopSelf();return START_NOT_STICKY;}
  if(live!=null)return START_NOT_STICKY;
  store=Store.get(this);notices=getSystemService(NotificationManager.class);
  notices.createNotificationChannel(new NotificationChannel("route","ضبط مسیر",NotificationManager.IMPORTANCE_LOW));
  notices.createNotificationChannel(new NotificationChannel("spots","پیشنهاد توقف",NotificationManager.IMPORTANCE_DEFAULT));
  try{
   startForeground(16,ongoing());
   mode=intent.getStringExtra("mode");
   title=intent.getStringExtra("title");id=store.create(title);started=System.currentTimeMillis();
   LocationManager lm=getSystemService(LocationManager.class);
   lm.requestLocationUpdates(LocationManager.GPS_PROVIDER,5000,0,this);
   live=this;Widget.refresh(this);handler.post(tick);
  }catch(Exception e){Store.status="مجوز مکان دقیق و GPS را بررسی کن";stopSelf();}
  return START_NOT_STICKY;
 }
 void mark(Location point,String label){
  int n=Math.min(100,label.length());if(n>0&&Character.isHighSurrogate(label.charAt(n-1)))n--;
  store.append(id,point,"mark",label.substring(0,n));store.schedule();
 }
 void togglePause(){
  LocationManager lm=getSystemService(LocationManager.class);
  if(!paused){
   paused=true;pauseAt=System.currentTimeMillis();lm.removeUpdates(this);
   fix=null;anchor=null;lastFix=0;detach();message="ضبط در مکث";notices.cancel(17);offered=suggestion=false;store.send();
  }else{
   lm.requestLocationUpdates(LocationManager.GPS_PROVIDER,5000,0,this);
   started+=System.currentTimeMillis()-pauseAt;paused=false;message="در انتظار GPS";last="";
  }
  notices.notify(16,ongoing());Widget.refresh(this);
 }
 public void onLocationChanged(Location p){
  if(paused||live!=this||!p.hasAccuracy()||p.getAccuracy()>50||SystemClock.elapsedRealtimeNanos()-p.getElapsedRealtimeNanos()>30000000000L)return;
  long now=System.currentTimeMillis();
  boolean gap=previous!=null&&now-lastFix>60000;
  float delta=previous==null?0:previous.distanceTo(p);
  if(!gap&&previous!=null&&delta>Math.max(90,65*(p.getElapsedRealtimeNanos()-previous.getElapsedRealtimeNanos())/1e9))return;
  lastFix=now;
  if(gap)motion.reset();
  double angle=previous==null?0:Math.toRadians(previous.bearingTo(p));
  boolean moved=previous==null||gap||motion.accept(delta*Math.sin(angle),delta*Math.cos(angle),p.getAccuracy(),previous.getAccuracy(),p.hasSpeed()?p.getSpeed():-1);
  fix=moved?p:previous;
  if(gap||anchor==null||anchor.distanceTo(fix)>32){
   anchor=fix;anchorTime=now;offered=suggestion=false;notices.cancel(17);Widget.refresh(this);
  }
  int minutes=new int[]{2,5,10}[store.prefs.getInt("delay",0)];
  if(!offered&&now-anchorTime>=minutes*60000L&&!motion.moving){
   offered=suggestion=true;Widget.refresh(this);
   notices.notify(17,notification("spots").setContentTitle(minutes+" دقیقه اینجا ماندی").setContentText("عکس یا خاطره‌ای از اینجا ثبت می‌کنی؟")
    .setContentIntent(Memo.action(this,false)).setAutoCancel(true)
    .addAction(new Notification.Action.Builder(null,"عکس",Memo.action(this,true)).build())
    .addAction(new Notification.Action.Builder(null,"یادداشت",Memo.action(this,false)).build()).build());
  }
  if(moved||!mode.equals(previousMode)){
   store.append(id,fix,gap?"gap":"point",mode);
   line.add(new double[]{fix.getLatitude(),fix.getLongitude(),gap?1:0});
   if(!gap&&moved)meters+=delta;
   previous=fix;previousMode=mode;
   store.schedule();
  }
  message=(motion.moving?"در حرکت":"بدون حرکت تأییدشده")+" · دقت "+Math.round(p.getAccuracy())+" متر";
  readSong();
  if(now-lastUpload>30000){lastUpload=now;store.send();}
 }
 public void onStatusChanged(String s,int i,Bundle b){}
 public void onProviderDisabled(String s){message="GPS خاموش است";}
 public void onProviderEnabled(String s){}
 private final MediaController.Callback changes=new MediaController.Callback(){
  public void onMetadataChanged(MediaMetadata m){readSong();}
  public void onPlaybackStateChanged(PlaybackState p){readSong();}
  public void onSessionDestroyed(){detach();}
 };
 void detach(){if(spotify!=null)spotify.unregisterCallback(changes);spotify=null;song="";}
 void readSong(){
  if(live!=this||spotify==null||!store.prefs.getBoolean("music",false))return;
  try{
   PlaybackState state=spotify.getPlaybackState();MediaMetadata m=spotify.getMetadata();
   if(state==null||state.getState()!=PlaybackState.STATE_PLAYING||m==null){song="";return;}
   String title=m.getString(MediaMetadata.METADATA_KEY_TITLE),artist=m.getString(MediaMetadata.METADATA_KEY_ARTIST);
   if(title==null||title.trim().isEmpty())return;
   song=title+(artist==null?"":" · "+artist);
   if(fix!=null&&System.currentTimeMillis()-lastFix<30000&&!last.equals(song)){
    mark(fix,"♫ "+song);tracks++;last=song;
   }
  }catch(SecurityException e){detach();}
 }
 void connectMusic(){
  if(!store.prefs.getBoolean("music",false)){detach();return;}
  try{
   MediaController found=null;
   for(MediaController c:getSystemService(MediaSessionManager.class).getActiveSessions(new ComponentName(this,Music.class))){
    if("com.spotify.music".equals(c.getPackageName())){found=c;break;}
   }
   if(found==null){detach();return;}
   if(spotify==null||!spotify.getSessionToken().equals(found.getSessionToken())){
    detach();spotify=found;spotify.registerCallback(changes,handler);
   }
   readSong();
  }catch(SecurityException e){detach();}
 }
 final Runnable tick=new Runnable(){public void run(){
  if(live!=Recorder.this)return;
  if(!paused)connectMusic();
  if(fix!=null&&System.currentTimeMillis()-lastFix>30000)message="در انتظار GPS";
  notices.notify(16,ongoing());handler.postDelayed(this,8000);
 }};
 public void onDestroy(){
  handler.removeCallbacksAndMessages(null);detach();
  getSystemService(LocationManager.class).removeUpdates(this);
  if(live==this){live=null;Widget.refresh(this);store.send();}
  if(notices!=null)notices.cancel(17);
  stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();
 }
}
