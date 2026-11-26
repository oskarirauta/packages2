'use strict';

import * as parental from 'parental';

function execute(callback) {
    try {
        return callback();
    }
    catch (e) {
        return {
            success: false,
            error: e.message ?? sprintf("%s", e)
        };
    }
}

return {
    parental: {
        status: {
            call: function() {
                return execute(function() {
                    return parental.snapshot();
                });
            }
        },

        enable: {
            call: function() {
                return execute(function() {
                    return parental.set_enabled(true);
                });
            }
        },

        disable: {
            call: function() {
                return execute(function() {
                    return parental.set_enabled(false);
                });
            }
        },

        block: {
            args: {
                service: ''
            },
            call: function(request) {
                return execute(function() {
                    return parental.set_service(
                        request.args.service, true);
                });
            }
        },

        unblock: {
            args: {
                service: ''
            },
            call: function(request) {
                return execute(function() {
                    return parental.set_service(
                        request.args.service, false);
                });
            }
        },

        block_all: {
            call: function() {
                return execute(function() {
                    return parental.set_all(true);
                });
            }
        },

        allow_all: {
            call: function() {
                return execute(function() {
                    return parental.set_all(false);
                });
            }
        },

        restricted: {
            args: {
                mode: ''
            },
            call: function(request) {
                return execute(function() {
                    return parental.set_restricted(
                        request.args.mode);
                });
            }
        },

        list_services: {
            call: function() {
                return execute(parental.service_list);
            }
        },

        save_services: {
            args: {
                revision: '',
                services: []
            },
            call: function(request) {
                return execute(function() {
                    return parental.save_services(
                        request.args.revision, request.args.services);
                });
            }
        },

        reload: {
            call: function() {
                return execute(function() {
                    return parental.apply();
                });
            }
        }
    }
};
