package dev.pages.parsehjournal;
import android.app.*;
import android.content.*;
import android.widget.*;
import android.view.*;
import android.os.*;
import android.location.Location;
import android.graphics.*;
import android.provider.MediaStore;
import android.net.Uri;
import android.util.Base64;
import android.media.ExifInterface;
import android.text.InputFilter;
import java.io.*;
import java.util.UUID;
public final class Memo extends Activity{
 EditText title,note;ImageView preview;String id,filename;Location point;long when;Button save;
 static Intent intent(Context c,boolean camera){return new Intent(c,Memo.class).putExtra("camera",camera);}
 static PendingIntent action(Context c,boolean camera){
  return PendingIntent.getActivity(c,camera?80:81,intent(c,camera),PendingIntent.FLAG_IMMUTABLE);
 }
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
 void style(View v,int color){
  android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();bg.setCornerRadius(dp(14));bg.setColor(color);
  v.setBackground(bg);v.setPadding(dp(14),dp(12),dp(14),dp(12));
  LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(14);v.setLayoutParams(p);
  if(v instanceof TextView){TextView text=(TextView)v;text.setTextColor(0xff103e36);text.setTextSize(16);text.setHintTextColor(0xff526962);text.setMinHeight(dp(52));}
 }
 public void onCreate(Bundle b){
  super.onCreate(b);
  if(b==null){
   Recorder r=Recorder.live;
   if(r==null||r.fix==null||System.currentTimeMillis()-r.lastFix>45000){
    toast("اول ضبط را روشن کن و منتظر GPS بمان.");finish();return;
   }
   r.suggestion=false;r.notices.cancel(17);
   id=r.id;point=new Location(r.fix);when=System.currentTimeMillis();
   filename=UUID.randomUUID()+".jpg";
  }else{
   id=b.getString("trip");point=b.getParcelable("point");filename=b.getString("file");when=b.getLong("when");
  }
  ScrollView scroll=new ScrollView(this);LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
  scroll.setBackgroundColor(0xfffffefa);l.setPadding(dp(20),dp(38),dp(20),dp(44));scroll.addView(l);setContentView(scroll);
  TextView h=new TextView(this);h.setTypeface(Typeface.DEFAULT_BOLD);h.setText("ثبت در این نقطه · "+Store.clock(when));h.setTextSize(20);h.setTextColor(0xff103c36);l.addView(h);
  title=new EditText(this);title.setHint("نام نقطه");title.setSingleLine();title.setFilters(new InputFilter[]{new InputFilter.LengthFilter(100)});title.setId(102);l.addView(title);
  note=new EditText(this);note.setId(103);note.setHint("یادداشت");note.setMinLines(3);note.setFilters(new InputFilter[]{new InputFilter.LengthFilter(4000)});l.addView(note);
  preview=new ImageView(this);preview.setAdjustViewBounds(true);preview.setMaxHeight(650);l.addView(preview);
  Button photo=new Button(this);photo.setText("گرفتن عکس");photo.setOnClickListener(v->camera());l.addView(photo);
  save=new Button(this);save.setText("ذخیره در مسیر خصوصی");save.setOnClickListener(v->commit());l.addView(save);
  style(title,0xfff0f4ee);style(note,0xfff0f4ee);style(photo,0xffdcf1e6);style(save,0xff103e36);save.setTextColor(Color.WHITE);
  Button cancel=new Button(this);cancel.setText("بازگشت");cancel.setOnClickListener(v->finish());l.addView(cancel);style(cancel,Color.TRANSPARENT);
  if(b==null&&getIntent().getBooleanExtra("camera",false))camera();
  else if(file().exists())showPhoto();
 }
 protected void onSaveInstanceState(Bundle b){
  super.onSaveInstanceState(b);b.putString("trip",id);b.putString("file",filename);b.putParcelable("point",point);b.putLong("when",when);
 }
 File file(){return new File(getCacheDir(),filename);}
 Uri uri(){return Uri.parse("content://dev.pages.parsehjournal.photos/"+filename);}
 void camera(){
  try{
   Intent i=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,uri());
   i.setClipData(ClipData.newRawUri("spot",uri()));i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
   startActivityForResult(i,70);
  }catch(Exception e){toast("دوربین در دسترس نیست");}
 }
 Bitmap image() throws Exception{
  String path=file().getPath();
  BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;BitmapFactory.decodeFile(path,opt);
  opt.inJustDecodeBounds=false;opt.inSampleSize=1;
  while(Math.max(opt.outWidth,opt.outHeight)/opt.inSampleSize>1400)opt.inSampleSize*=2;
  Bitmap b=BitmapFactory.decodeFile(path,opt);if(b==null)throw new IOException();
  int orientation=new ExifInterface(path).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);
  Matrix matrix=new Matrix();matrix.postRotate(orientation==6?90:orientation==3?180:orientation==8?270:0);
  return Bitmap.createBitmap(b,0,0,b.getWidth(),b.getHeight(),matrix,true);
 }
 void showPhoto(){try{preview.setImageBitmap(image());}catch(Exception e){toast("عکس خوانده نشد؛ دوباره عکس بگیر.");}}
 protected void onActivityResult(int r,int result,Intent data){
  super.onActivityResult(r,result,data);revokeUriPermission(uri(),3);
  if(result==RESULT_OK)showPhoto();
 }
 void commit(){
  String name=title.getText().toString().trim(),body=note.getText().toString().trim();
  if(name.isEmpty()&&body.isEmpty()&&file().length()==0){toast("نام، عکس یا یادداشت اضافه کن");return;}
  try{
   String photo="";
   if(file().length()>0){
    Bitmap b=image();ByteArrayOutputStream out=new ByteArrayOutputStream();
    do{
     out.reset();b.compress(Bitmap.CompressFormat.JPEG,78,out);
     if(out.size()<=350000)break;
     b=Bitmap.createScaledBitmap(b,Math.max(1,b.getWidth()/2),Math.max(1,b.getHeight()/2),true);
    }while(true);
    photo="data:image/jpeg;base64,"+Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);
   }
   Store s=Store.get(this);
   s.attach(id,point,"mark",name.isEmpty()?"توقف "+Store.clock(when):name,body,photo,when);
   s.send();getSystemService(NotificationManager.class).cancel(17);
   toast("در مسیر ذخیره شد");finish();
  }catch(Exception e){toast("ثبت انجام نشد؛ دوباره تلاش کن");}
 }
 protected void onDestroy(){if(isFinishing()&&filename!=null)file().delete();super.onDestroy();}
}
