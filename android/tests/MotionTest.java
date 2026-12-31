package dev.pages.parsehjournal;
public class MotionTest {
 public static void main(String[] args){
  Motion filter=new Motion();
  double[][] jitter={{-9,3},{18,-19},{11,-15},{-1,-19},{9,-17},{2,-12}};
  for(double[] q:jitter)if(filter.accept(q[0],q[1],5,5,0))throw new AssertionError("stationary drift");
  filter.reset();
  for(int i=0;i<200;i++)if(filter.accept(5*Math.sin(i),5*Math.cos(i),4,5,0))throw new AssertionError("jitter");
  if(filter.accept(40,40,5,5,1))throw new AssertionError("spike");
  if(filter.accept(0,15,5,5,1))throw new AssertionError("direction");
  if(!filter.accept(0,21,5,5,1.2f))throw new AssertionError("walking");
  if(!filter.accept(0,8,5,5,1.2f))throw new AssertionError("continued walking");
  filter.reset();
  if(filter.accept(28,1,5,5,-1)||filter.accept(31,1,5,5,-1)||!filter.accept(35,1,5,5,-1))throw new AssertionError("missing speed");
  System.out.println("Motion checks passed");
 }
}
