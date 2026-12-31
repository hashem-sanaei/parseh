package dev.pages.parsehjournal;
import android.content.*;
import android.webkit.*;
import android.database.Cursor;
import org.json.*;
import java.util.*;
final class RouteMap extends WebView {
 String pending="",lastId="";boolean ready;int count=-1,marks=-1;
 RouteMap(Context ctx){this(ctx,false);}
 RouteMap(Context ctx,boolean studio){
  super(ctx);
  getSettings().setJavaScriptEnabled(true);
  getSettings().setAllowContentAccess(false);getSettings().setAllowFileAccess(false);
  getSettings().setUserAgentString(getSettings().getUserAgentString()+" Parseh/1.3 (+https://parseh-journal.pages.dev/)");
  setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
    android.net.Uri u=req.getUrl();
    if(studio&&req.isForMainFrame()&&req.hasGesture()&&"parseh".equals(u.getScheme())&&"control".equals(u.getHost())
       &&"file:///android_asset/map.html?studio".equals(view.getUrl()))((Main)ctx).command(u.getLastPathSegment());
    return true;
   }
   public void onPageFinished(WebView v,String url){ready=true;if(!pending.isEmpty())evaluateJavascript(pending,null);if(studio)((Main)ctx).refreshNow();}
  });
  setOnTouchListener((v,e)->{if(getParent()!=null)getParent().requestDisallowInterceptTouchEvent(e.getAction()!=1&&e.getAction()!=3);return false;});
  loadUrl("file:///android_asset/map.html"+(studio?"?studio":""));
 }
 void display(org.json.JSONArray stops,boolean old)throws Exception{
  JSONArray points=new JSONArray(),items=new JSONArray();
  for(int i=0;i<stops.length();i++){
   JSONObject st=stops.getJSONObject(i);JSONArray path=st.optJSONArray("path");
   if(path!=null)for(int j=0;j<path.length();j++)points.put(path.getJSONArray(j));
   points.put(new JSONArray().put(st.getDouble("lat")).put(st.getDouble("lng")).put(i>0&&(path==null||path.length()==0)?1:0));
   JSONArray spots=st.optJSONArray("spots");
   if(spots!=null)for(int j=0;j<spots.length();j++){
    JSONObject m=spots.getJSONObject(j);
    items.put(new JSONArray().put(m.optString("notes").split(" · ")[0]).put(m.optString("title")).put(m.getDouble("lat")).put(m.getDouble("lng")));
   }
  }
  pending="draw("+new JSONObject().put("legacy",old).put("points",points).put("songs",items)+",true)";
  if(ready)evaluateJavascript(pending,null);
 }
 void show(Store db,String id,ArrayList<double[]> points){
  int n=(int)android.database.DatabaseUtils.longForQuery(db.getReadableDatabase(),"SELECT count(*) FROM events WHERE id=? AND kind='mark'",new String[]{id});
  if(id.equals(lastId)&&count==points.size()&&marks==n)return;
  lastId=id;count=points.size();marks=n;
  try(Cursor c=db.getReadableDatabase().rawQuery("SELECT t,title,x,y FROM events WHERE id=? AND kind='mark' ORDER BY rowid",new String[]{id})){
   JSONArray items=new JSONArray(),geo=new JSONArray();
   while(c.moveToNext())items.put(new JSONArray().put(Store.clock(c.getLong(0))).put(c.getString(1)).put(c.getDouble(2)).put(c.getDouble(3)));
   for(double[] p:points)geo.put(new JSONArray().put(p[0]).put(p[1]).put(p[2]));
   boolean old=android.database.DatabaseUtils.longForQuery(db.getReadableDatabase(),"SELECT count(*) FROM events WHERE id=? AND note IS NULL",new String[]{id})>0;
   pending="draw("+new JSONObject().put("legacy",old).put("points",geo).put("songs",items).toString()+",true)";
   if(ready)evaluateJavascript(pending,null);
  }catch(Exception ignored){}
 }
}
