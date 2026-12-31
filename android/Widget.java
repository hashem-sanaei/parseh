package dev.pages.parsehjournal;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.widget.*;
public final class Widget extends AppWidgetProvider{
 static void pin(Context c){
  AppWidgetManager m=AppWidgetManager.getInstance(c);
  if(m==null||!m.isRequestPinAppWidgetSupported()||!m.requestPinAppWidget(new ComponentName(c,Widget.class),null,null))
   Toast.makeText(c,"روی صفحهٔ اصلی نگه دار و از ویجت‌ها پرسه را انتخاب کن.",Toast.LENGTH_LONG).show();
 }
 public void onUpdate(Context c,AppWidgetManager m,int[] ids){refresh(c);}
 static void refresh(Context c){
  AppWidgetManager m=AppWidgetManager.getInstance(c);if(m==null)return;
  RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget);
  Recorder r=Recorder.live;
  v.setTextViewText(R.id.status,r==null?"پرسه · باز کردن مسیر":r.paused?"پرسه · ضبط در مکث":r.offered?"اینجا مکث داشتی؛ ثبتش کنیم؟":r.fix==null?"پرسه · منتظر موقعیت":"پرسه · ضبط روشن");
  v.setOnClickPendingIntent(R.id.status,PendingIntent.getActivity(c,11,new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE));
  v.setOnClickPendingIntent(R.id.note,Memo.action(c,false));
  v.setOnClickPendingIntent(R.id.photo,Memo.action(c,true));
  m.updateAppWidget(new ComponentName(c,Widget.class),v);
 }
}
