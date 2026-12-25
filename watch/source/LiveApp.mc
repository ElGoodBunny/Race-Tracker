import Toybox.Application;
import Toybox.WatchUi;

class LiveApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        return [new LiveField()];
    }
}
