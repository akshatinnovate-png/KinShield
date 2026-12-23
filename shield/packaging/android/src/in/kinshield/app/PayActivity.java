package in.kinshield.app;

import android.content.Intent;

/* A payment link was tapped somewhere on the phone. Same app, but it answers the shop that asked once the real UPI app is done. */
public class PayActivity extends MainActivity {
    @Override protected String start() { return super.start() + "?noboot"; }
    @Override protected void paid(int result, Intent data) {
        if (data == null && result != RESULT_OK) return; // they backed out of choosing an app: stay here
        setResult(result, data);
        finish();
    }
}
