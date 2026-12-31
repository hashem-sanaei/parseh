package dev.pages.parsehjournal;

// Work in metres relative to the last confirmed position.
final class Motion {
 int votes; double east,north; boolean moving;
 void reset(){votes=0;moving=false;}
 boolean accept(double x,double y,float accuracy,float prior,float speed){
  double d=Math.hypot(x,y);
  double uncertainty=Math.min(34,Math.hypot(accuracy,Math.min(prior,18)));
  double limit=moving?Math.max(6,uncertainty*.8):Math.max(14,uncertainty*1.3);
  if(d<limit){votes=0;if(speed<.65||d<3)moving=false;return false;}
  if(moving&&speed>=.7&&d>=limit)return true;
  double last=Math.hypot(east,north);
  boolean coherent=votes>0&&x*east+y*north>.75*d*last&&d>=last-4;
  votes=coherent?votes+1:1;east=x;north=y;
  if(votes>=2&&(speed>=.75||d>Math.max(26,limit*1.6)&&votes>=3)){
   votes=0;moving=true;return true;
  }
  return false;
 }
}
