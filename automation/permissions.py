def inject_permission_hooks(page) -> None:
    """
    Injects script before page load to intercept permission API calls.
    Must be called BEFORE page.goto().
    """
    page.add_init_script("""
        window._permissionsRequested = [];
        
        const origGetUserMedia = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
        if (origGetUserMedia) {
            navigator.mediaDevices.getUserMedia = function(constraints) {
                if (constraints.video) window._permissionsRequested.push('camera');
                if (constraints.audio) window._permissionsRequested.push('microphone');
                return origGetUserMedia(constraints);
            };
        }

        const origGetCurrentPosition = navigator.geolocation?.getCurrentPosition?.bind(navigator.geolocation);
        if (origGetCurrentPosition) {
            navigator.geolocation.getCurrentPosition = function(...args) {
                window._permissionsRequested.push('geolocation');
                return origGetCurrentPosition(...args);
            };
        }

        const origNotificationRequest = Notification.requestPermission?.bind(Notification);
        if (origNotificationRequest) {
            Notification.requestPermission = function(...args) {
                window._permissionsRequested.push('notifications');
                return origNotificationRequest(...args);
            };
        }
    """)


def collect_permission_results(page) -> list:
    """
    Collects intercepted permission calls after page load.
    Must be called AFTER page.wait_for_timeout().
    """
    requested = page.evaluate("() => window._permissionsRequested || []")
    return list(set(requested))