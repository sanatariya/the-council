module.exports = {
  apps: [{
    name:         'council-bridge',
    script:       'server.js',
    cwd:          '/home/sanat/apps/council-bridge',
    env_file:     '/home/sanat/apps/council-bridge/.env',
    watch:        false,
    max_restarts: 50,
    restart_delay: 3000,
    error_file:   '/home/sanat/.pm2/logs/council-bridge-error.log',
    out_file:     '/home/sanat/.pm2/logs/council-bridge-out.log',
  }]
};
