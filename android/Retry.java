package dev.pages.parsehjournal;
import android.app.job.*;
public final class Retry extends JobService{
 public boolean onStartJob(JobParameters p){Store.io.execute(()->jobFinished(p,Store.get(this).sync()));return true;}
 public boolean onStopJob(JobParameters p){return true;}
}
