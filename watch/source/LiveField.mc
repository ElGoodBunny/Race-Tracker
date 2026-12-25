// Data field "Race Live" (docs/tasks/073-claude-connectiq-datenfeld.md).
// While the activity timer runs it takes a point every SAMPLE_S seconds and posts the buffer at most every SEND_S
// seconds through the Garmin Connect app to supabase/functions/connectiq. One request at a time. Failed batches go
// back to the front of the buffer, the buffer keeps at most MAX_BUFFER points (oldest go first).
// The field shows "<ok>/<tries>" while sending works and "E<code> <waiting>" after a failed request (E-8: no answer
// within WATCHDOG_S, E-9: the call itself failed). Both counters
// also go with every request, so the server log has them even when the last request failed.

import Toybox.Activity;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.Time;
import Toybox.WatchUi;

class LiveField extends WatchUi.SimpleDataField {
    const SAMPLE_S = 5;
    const SEND_S = 15;
    const MAX_BUFFER = 90;
    const MAX_PER_REQUEST = 30;
    const WATCHDOG_S = 90;

    private var _buffer = [];
    private var _inFlight = null;
    private var _lastSample = 0;
    private var _lastSend = 0;
    private var _tries = 0;
    private var _ok = 0;
    private var _lastCode = 0;
    private var _sentAt = 0;

    function initialize() {
        SimpleDataField.initialize();
        label = "Live";
    }

    function compute(info) {
        var now = Time.now().value();
        if (info.timerState == Activity.TIMER_STATE_ON && now - _lastSample >= SAMPLE_S) {
            _lastSample = now;
            sample(info, now);
        }
        // A callback that never arrives would block sending for the rest of the run.
        if (_inFlight != null && _sentAt > 0 && now - _sentAt >= WATCHDOG_S) {
            requeue();
            _lastCode = -8;
        }
        if (_inFlight == null && _buffer.size() > 0 && now - _lastSend >= SEND_S) {
            _lastSend = now;
            send();
        }
        return status();
    }

    // Without a GPS position there is nothing the page can show, so no point.
    private function sample(info, now) {
        var loc = info.currentLocation;
        if (loc == null) {
            return;
        }
        var deg = loc.toDegrees();
        var p = { "t" => now, "lat" => deg[0], "lng" => deg[1] };
        if (info.currentLocationAccuracy != null) {
            p["q"] = info.currentLocationAccuracy;
        }
        if (info.currentHeartRate != null) {
            p["hr"] = info.currentHeartRate;
        }
        if (info.currentCadence != null) {
            p["cad"] = info.currentCadence;
        }
        if (info.altitude != null) {
            p["alt"] = info.altitude;
        }
        _buffer.add(p);
        trim();
    }

    private function trim() {
        var n = _buffer.size();
        if (n > MAX_BUFFER) {
            _buffer = _buffer.slice(n - MAX_BUFFER, null);
        }
    }

    private function send() {
        var n = _buffer.size() < MAX_PER_REQUEST ? _buffer.size() : MAX_PER_REQUEST;
        _inFlight = _buffer.slice(0, n);
        _buffer = _buffer.slice(n, null);
        _tries += 1;
        _sentAt = Time.now().value();
        try {
            Communications.makeWebRequest(
                Config.URL,
                { "points" => _inFlight, "tries" => _tries, "ok" => _ok },
                {
                    :method => Communications.HTTP_REQUEST_METHOD_POST,
                    :headers => {
                        "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON,
                        "Authorization" => "Bearer " + Config.TOKEN
                    },
                    :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
                },
                new LiveRequest(self, _tries).method(:onResponse)
            );
        } catch (e) {
            // The callback never comes for a call that threw: put the batch back, or the field would stall.
            requeue();
            _lastCode = -9;
        }
    }

    private function requeue() {
        if (_inFlight != null) {
            _buffer = _inFlight.addAll(_buffer);
            trim();
        }
        _inFlight = null;
    }

    // 200: done. 400, 401, 404, 413: the server will never take this batch (body, token, race, size), drop it.
    // Everything else (no Bluetooth, timeout, 408, 429, 5xx): put it back in front and try again later.
    // number is the number of the request. An answer to an older one (after the watchdog gave up on it) is ignored:
    // its points are back in the buffer already, a resend is dropped by the server as a duplicate.
    function onResponse(code as Lang.Number, number as Lang.Number) as Void {
        if (number != _tries) {
            return;
        }
        _lastCode = code;
        _sentAt = 0;
        if (code == 200) {
            _ok += 1;
            _inFlight = null;
        } else if (code == 400 || code == 401 || code == 404 || code == 413) {
            _inFlight = null;
        } else {
            requeue();
        }
    }

    private function status() {
        if (_tries == 0) {
            return "bereit";
        }
        if (_lastCode == 200) {
            return _ok.toString() + "/" + _tries;
        }
        return "E" + _lastCode + " " + _buffer.size();
    }
}

// Remembers which request an answer belongs to. The :context option cannot do that: when a request fails right away,
// makeWebRequest calls back with two arguments only, and a callback with three crashes the field.
class LiveRequest {
    private var _field as LiveField;
    private var _number as Lang.Number;

    function initialize(field as LiveField, number as Lang.Number) {
        _field = field;
        _number = number;
    }

    function onResponse(code as Lang.Number, data as Communications.ContentType or Null) as Void {
        _field.onResponse(code, _number);
    }
}
