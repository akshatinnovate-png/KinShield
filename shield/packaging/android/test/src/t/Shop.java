package t;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;

/* Stands in for a shopping app: asks for a payment and waits for the answer. */
public class Shop extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(getIntent().getStringExtra("u")));
        i.setClassName("in.kinshield.app", "in.kinshield.app.PayActivity");
        startActivityForResult(i, 1);
    }
    @Override protected void onActivityResult(int code, int result, Intent d) {
        Log.i("TESTUPI", "shop got " + result + " " + (d == null ? null : d.getStringExtra("response")));
        finish();
    }
}
