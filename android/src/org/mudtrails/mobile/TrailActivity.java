package org.mudtrails.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.util.Collections;

/** Single offline origin. Opens no external intents; exposes no JavascriptInterface. */
@SuppressWarnings("deprecation")
public final class TrailActivity extends Activity {
    private static final String HOME="file:///android_asset/index.html";
    private static final int BG=Color.rgb(16,25,20);
    private FrameLayout field;
    private WebView game;
    private boolean foreground,loaded,backBusy;
    private AlertDialog exit;
    private final Runnable backTimeout=()->{if(backBusy){backBusy=false;offerExit();}};

    @Override protected void onCreate(Bundle state){
        super.onCreate(state);field=new FrameLayout(this);field.setBackgroundColor(BG);setContentView(field);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Keep controls OUTSIDE a physical cutout in either landscape orientation.
        if(Build.VERSION.SDK_INT>=28){
            android.view.WindowManager.LayoutParams p=getWindow().getAttributes();
            p.layoutInDisplayCutoutMode=android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
            getWindow().setAttributes(p);
            Cutout.guard(field);
        }
        immersive();panel("Запуск внедорожной трассы…",false);
        if(Build.VERSION.SDK_INT>=33)Back33.register(this);
        field.post(()->{if(live())startGame();});
    }
    private static class Cutout {
        static void guard(FrameLayout f){
            f.setOnApplyWindowInsetsListener((v,i)->{
                android.view.DisplayCutout c=i.getDisplayCutout();
                if(c==null)v.setPadding(0,0,0,0);else v.setPadding(c.getSafeInsetLeft(),c.getSafeInsetTop(),c.getSafeInsetRight(),c.getSafeInsetBottom());
                return i;
            });
        }
    }
    private static class Back33 {
        static void register(TrailActivity a){
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,a::back);
        }
    }
    private void immersive(){
        if(field!=null)field.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus)immersive();}
    private boolean live(){return field!=null&&!isFinishing()&&!isDestroyed();}
    private void panel(String text,boolean failed){
        if(!live())return;field.removeAllViews();
        LinearLayout p=new LinearLayout(this);p.setOrientation(LinearLayout.VERTICAL);p.setGravity(Gravity.CENTER);
        int m=(int)(20*getResources().getDisplayMetrics().density);p.setPadding(m,m,m,m);
        TextView title=new TextView(this);title.setText("MUD TRAILS MOBILE");title.setTextSize(22);title.setTextColor(0xffe8b05f);p.addView(title);
        TextView detail=new TextView(this);detail.setGravity(Gravity.CENTER);detail.setText(text);detail.setTextSize(15);detail.setTextColor(Color.WHITE);p.addView(detail);
        if(failed){
            Button retry=new Button(this);retry.setText("Повторить запуск");retry.setOnClickListener(v->startGame());p.addView(retry);
            Button close=new Button(this);close.setText("Выйти");close.setOnClickListener(v->finish());p.addView(close);
        }
        field.addView(p,new FrameLayout.LayoutParams(-1,-1));
    }
    private static boolean home(Uri target){
        return target!=null&&"file".equals(target.getScheme())&&(target.getAuthority()==null||target.getAuthority().isEmpty())
            &&"/android_asset/index.html".equals(target.getEncodedPath())&&target.getQuery()==null;
    }
    private class LocalClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v,String target){return !home(Uri.parse(target));}
        @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return !home(req.getUrl());}
        @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
            Uri u=r.getUrl();String sc=u.getScheme();if(home(u))return null;
            if(!r.isForMainFrame()&&("data".equals(sc)||"blob".equals(sc)))return null;
            return new WebResourceResponse("text/plain","utf-8",403,"Offline",Collections.<String,String>emptyMap(),new ByteArrayInputStream(new byte[0]));
        }
        @Override public void onPageFinished(WebView v,String url){
            if(v!=game||!live()||!home(Uri.parse(url)))return;loaded=true;if(!foreground)signal(false);
        }
        @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError err){
            if(req.isForMainFrame()&&v==game&&live())failed("Не удалось открыть встроенный файл игры.");
        }
    }
    private final class LocalClient26 extends LocalClient {
        @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail detail){
            if(w==game&&live())failed("Система остановила графический процесс. Закройте другие приложения и попробуйте ещё раз.");return true;
        }
    }
    private void startGame(){
        if(!live())return;disposeView();loaded=false;backBusy=false;
        try{
            WebView.setWebContentsDebuggingEnabled(false);
            game=new WebView(this);WebView w=game;WebSettings s=w.getSettings();
            s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowContentAccess(false);
            s.setAllowFileAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
            s.setBlockNetworkLoads(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportZoom(false);
            s.setMediaPlaybackRequiresUserGesture(true);s.setTextZoom(100);
            w.setBackgroundColor(BG);w.setHorizontalScrollBarEnabled(false);w.setVerticalScrollBarEnabled(false);w.setOverScrollMode(View.OVER_SCROLL_NEVER);
            w.setOnLongClickListener(v->true);
            w.setWebViewClient(Build.VERSION.SDK_INT>=26?new LocalClient26():new LocalClient());
            field.removeAllViews();field.addView(w,new FrameLayout.LayoutParams(-1,-1));w.loadUrl(HOME);
        }catch(RuntimeException|LinkageError e){failed("Не удалось запустить WebView. Обновите Android System WebView или Chrome.");}
    }
    private void disposeView(){
        WebView w=game;game=null;loaded=false;if(w==null)return;
        w.removeCallbacks(backTimeout);backBusy=false;
        try{if(w.getParent()==field)field.removeView(w);w.stopLoading();w.destroy();}catch(RuntimeException ignored){}
    }
    private void failed(String message){disposeView();panel(message,true);}
    private void cancelInput(){
        if(game==null)return;long t=SystemClock.uptimeMillis();MotionEvent cancel=MotionEvent.obtain(t,t,MotionEvent.ACTION_CANCEL,0,0,0);
        try{game.dispatchTouchEvent(cancel);}finally{cancel.recycle();}
    }
    private void signal(boolean up){
        if(game==null||!loaded)return;
        try{game.evaluateJavascript(up?"window.dispatchEvent(new Event('mudtrails:resume'))":"window.dispatchEvent(new Event('mudtrails:pause'))",null);}catch(RuntimeException ignored){}
    }
    private void offerExit(){
        if(!live()||!foreground||exit!=null)return;cancelInput();signal(false);
        exit=new AlertDialog.Builder(this).setTitle("Выйти из Mud Trails Mobile?").setMessage("Можно вернуться в игру или закрыть приложение.")
          .setNegativeButton("Остаться",null).setPositiveButton("Выйти",(d,w)->finish()).create();
        exit.setOnDismissListener(d->{exit=null;if(live()&&foreground){signal(true);immersive();}});exit.show();
    }
    private void back(){
        if(!live()||!foreground||exit!=null||backBusy)return;
        if(game==null||!loaded){offerExit();return;}
        cancelInput();backBusy=true;final WebView w=game;w.postDelayed(backTimeout,1200);
        try{
            w.evaluateJavascript("(function(){try{return typeof window.mudTrailsBack==='function'&&window.mudTrailsBack()===true;}catch(e){return false;}})()",result->{
                if(w!=game||!backBusy)return;w.removeCallbacks(backTimeout);backBusy=false;
                if(!"true".equals(result))offerExit();
            });
        }catch(RuntimeException e){w.removeCallbacks(backTimeout);backBusy=false;offerExit();}
    }
    @Override public void onBackPressed(){back();}
    @Override protected void onPause(){
        foreground=false;if(game!=null){cancelInput();signal(false);game.onPause();}super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();foreground=true;if(game!=null){game.onResume();signal(true);}immersive();
    }
    @Override protected void onDestroy(){
        if(exit!=null){exit.setOnDismissListener(null);exit.dismiss();exit=null;}disposeView();field=null;super.onDestroy();
    }
}
