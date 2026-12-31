package dev.pages.parsehjournal;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
public final class Photos extends ContentProvider{
 public boolean onCreate(){return true;}
 public String getType(Uri u){return "image/jpeg";}
 File path(Uri u){
  String n=u.getLastPathSegment();
  if(n==null||!n.matches("[0-9a-f-]{36}\\.jpg"))throw new IllegalArgumentException();
  return new File(getContext().getCacheDir(),n);
 }
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  return ParcelFileDescriptor.open(path(u),ParcelFileDescriptor.parseMode(mode));
 }
 public Cursor query(Uri u,String[] cols,String s,String[] a,String order){
  File f=path(u);
  MatrixCursor m=new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE});
  m.addRow(new Object[]{f.getName(),f.length()});return m;
 }
 public int delete(Uri u,String s,String[] a){return 0;}
 public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
}
