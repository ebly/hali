(function () {
  'use strict';

  var LINK_NAMES = ['百度', '夸克', '迅雷'];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeEpisode(ep) {
    var item = ep && typeof ep === 'object' ? ep : {};
    var byName = {};
    (Array.isArray(item.links) ? item.links : []).forEach(function (link) {
      if (link && typeof link.name === 'string') byName[link.name] = link.url;
    });
    item.title = typeof item.title === 'string' ? item.title : '';
    item.links = LINK_NAMES.map(function (name) {
      return { name: name, url: typeof byName[name] === 'string' ? byName[name] : '' };
    });
    return item;
  }

  function normalizeSettings(data) {
    var source = data || {};
    var seasons = Array.isArray(source.seasons) ? source.seasons : [];
    if (!seasons.length) {
      seasons = [{ name: '第1季', episodes: Array.isArray(source.episodes) ? source.episodes : [] }];
    }
    return {
      title: typeof source.title === 'string' ? source.title : '',
      intro: typeof source.intro === 'string' ? source.intro : '',
      seasons: seasons.map(function (season, index) {
        var item = season && typeof season === 'object' ? season : {};
        var episodes = (Array.isArray(item.episodes) ? item.episodes : []).map(normalizeEpisode);
        var total = Number(item.totalEpisodes);
        if (!Number.isInteger(total) || total < episodes.length) total = episodes.length;
        return {
          name: typeof item.name === 'string' ? item.name : ('第' + (index + 1) + '季'),
          totalEpisodes: total,
          episodes: episodes
        };
      })
    };
  }

  new Vue({
    el: '#app',
    data: function () {
      return {
        checking: true,
        loggedIn: false,
        username: '',
        loginForm: { username: '', password: '' },
        loggingIn: false,
        loginError: '',
        loading: false,
        loadError: '',
        saving: false,
        exporting: false,
        form: { title: '', intro: '', seasons: [{ name: '第1季', totalEpisodes: 1, episodes: [] }] },
        activeSeasonIndex: 0,
        snapshot: '',
        deployDirectory: '',
        directoryOptions: [],
        deployConfigOpen: false,
        deployConfigSaving: false,
        deployConfig: { host: '', port: 22, username: '', password: '', remoteRoot: '/var/www/html', hasPassword: false },
        publishing: false,
        lastDeploy: null
      };
    },
    computed: {
      dirty: function () {
        return this.loggedIn && this.snapshot !== JSON.stringify(this.form);
      },
      activeSeason: function () {
        return this.form.seasons[this.activeSeasonIndex] || this.form.seasons[0] || { name: '', episodes: [] };
      }
    },
    created: function () {
      window.addEventListener('beforeunload', this.onBeforeUnload);
      this.checkSession();
    },
    beforeDestroy: function () {
      window.removeEventListener('beforeunload', this.onBeforeUnload);
    },
    methods: {
      numberText: function (value) {
        var n = Number(value) || 0;
        return n < 10 ? '0' + n : String(n);
      },
      api: async function (url, options) {
        var opts = options || {};
        var headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
        if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
        var response;
        try {
          response = await fetch(url, {
            method: opts.method || 'GET',
            headers: headers,
            body: opts.body,
            credentials: 'same-origin',
            cache: 'no-store'
          });
        } catch (err) {
          var networkError = new Error('无法连接本地后台服务');
          networkError.status = 0;
          throw networkError;
        }
        var data = null;
        try { data = await response.json(); } catch (err) { data = null; }
        if (!response.ok) {
          var error = new Error((data && data.message) || ('请求失败（' + response.status + '）'));
          error.status = response.status;
          if (response.status === 401 && url !== '/api/login') {
            this.loggedIn = false;
            this.loading = false;
            this.loginError = '登录已过期，请重新登录';
          }
          throw error;
        }
        return data;
      },
      checkSession: async function () {
        try {
          var info = await this.api('/api/session');
          if (info && info.authenticated) {
            this.username = info.username || 'admin';
            this.loggedIn = true;
            await this.loadSettings();
          }
        } catch (err) {
          if (err.status !== 401) this.loginError = err.message;
        } finally {
          this.checking = false;
        }
      },
      loadSettings: async function () {
        this.loadError = '';
        this.loading = true;
        try {
          var data = await this.api('/api/settings');
          this.applySettings(data);
          await this.loadDeployConfig();
        } catch (err) {
          if (err.status !== 401) this.loadError = err.message || '加载设置失败';
        } finally {
          this.loading = false;
        }
      },
      applySettings: function (data) {
        var form = normalizeSettings(data);
        this.form = form;
        if (this.activeSeasonIndex >= form.seasons.length) this.activeSeasonIndex = 0;
        this.snapshot = JSON.stringify(form);
      },
      loadDeployConfig: async function () {
        try {
          var cfg = await this.api('/api/deploy-config');
          this.deployConfig = {
            host: cfg.host || '',
            port: cfg.port || 22,
            username: cfg.username || '',
            password: '',
            remoteRoot: cfg.remoteRoot || '/var/www/html',
            hasPassword: !!cfg.hasPassword
          };
          var dirs = await this.api('/api/deploy-directories');
          this.directoryOptions = Array.isArray(dirs.items) ? dirs.items : [];
        } catch (err) {
          if (err.status === 401) return;
        }
      },
      queryDirectorySuggestions: function (queryString, cb) {
        var q = String(queryString || '').trim().toLowerCase();
        var results = this.directoryOptions
          .filter(function (name) { return !q || name.toLowerCase().indexOf(q) !== -1; })
          .map(function (name) { return { value: name }; });
        cb(results);
      },
      saveDeployConfig: async function () {
        if (this.deployConfigSaving) return;
        this.deployConfigSaving = true;
        try {
          var payload = {
            host: this.deployConfig.host,
            port: Number(this.deployConfig.port),
            username: this.deployConfig.username,
            password: this.deployConfig.password || '',
            remoteRoot: this.deployConfig.remoteRoot
          };
          var cfg = await this.api('/api/deploy-config', { method: 'PUT', body: JSON.stringify(payload) });
          this.deployConfig = {
            host: cfg.host,
            port: cfg.port,
            username: cfg.username,
            password: '',
            remoteRoot: cfg.remoteRoot,
            hasPassword: !!cfg.hasPassword
          };
          this.deployConfigOpen = false;
          this.$message({ message: '服务器连接设置已保存', type: 'success', customClass: 'mujian-message', duration: 1800, showClose: false });
        } catch (err) {
          if (err.status !== 401) this.$message({ message: err.message || '保存失败', type: 'error', customClass: 'mujian-message', duration: 2600, showClose: false });
        } finally {
          this.deployConfigSaving = false;
        }
      },
      publish: async function () {
        if (this.publishing) return;
        if (!this.deployDirectory || !this.deployDirectory.trim()) {
          this.$message({ message: '请先填写目录名', type: 'warning', customClass: 'mujian-message', duration: 2000, showClose: false });
          return;
        }
        if (!this.deployConfig.host || !this.deployConfig.username || !this.deployConfig.hasPassword) {
          this.deployConfigOpen = true;
          this.$message({ message: '请先填写并保存服务器连接设置', type: 'warning', customClass: 'mujian-message', duration: 2400, showClose: false });
          return;
        }
        this.publishing = true;
        try {
          if (this.dirty) {
            var saved = await this.save(true);
            if (!saved) return;
          }
          var result = await this.api('/api/deploy', { method: 'POST', body: JSON.stringify({ directory: this.deployDirectory.trim() }) });
          this.lastDeploy = result;
          if (this.directoryOptions.indexOf(result.directory) < 0) this.directoryOptions.push(result.directory);
          this.$message({ message: '上传成功：' + result.remoteFile, type: 'success', customClass: 'mujian-message', duration: 2600, showClose: false });
        } catch (err) {
          if (err.status !== 401) this.$message({ message: err.message || '上传失败', type: 'error', customClass: 'mujian-message', duration: 3500, showClose: false });
        } finally {
          this.publishing = false;
        }
      },
      login: async function () {
        if (this.loggingIn) return;
        this.loginError = '';
        if (!this.loginForm.username || !this.loginForm.password) {
          this.loginError = '请输入账号和密码';
          return;
        }
        this.loggingIn = true;
        try {
          var info = await this.api('/api/login', {
            method: 'POST',
            body: JSON.stringify({ username: this.loginForm.username, password: this.loginForm.password })
          });
          this.username = (info && info.username) || this.loginForm.username;
          this.loggedIn = true;
          this.loginForm.password = '';
          await this.loadSettings();
        } catch (err) {
          this.loggedIn = false;
          this.loginError = err.message || '登录失败';
        } finally {
          this.loggingIn = false;
        }
      },
      logout: async function () {
        if (this.dirty && !window.confirm('有未保存的修改，仍要退出登录吗？')) return;
        try { await this.api('/api/logout', { method: 'POST' }); } catch (err) { /* ignore */ }
        this.loggedIn = false;
        this.snapshot = '';
        this.form = { title: '', intro: '', seasons: [{ name: '第1季', totalEpisodes: 1, episodes: [] }] };
        this.activeSeasonIndex = 0;
        this.loginForm.username = this.username || '';
        this.loginForm.password = '';
        this.loginError = '';
        this.loading = false;
        this.loadError = '';
      },
      save: async function (silent) {
        if (this.saving) return false;
        if (!this.dirty) return true;
        this.saving = true;
        try {
          var payload = {
            title: this.form.title,
            intro: this.form.intro,
            seasons: this.form.seasons.map(function (season) {
              return {
                name: season.name,
                totalEpisodes: season.totalEpisodes,
                episodes: season.episodes.map(function (ep) {
                  return {
                    number: ep.number,
                    title: ep.title,
                    links: ep.links.map(function (link) { return { name: link.name, url: link.url }; })
                  };
                })
              };
            })
          };
          var data = await this.api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
          this.applySettings(data);
          if (!silent) {
            this.$message({
              message: '保存成功，刷新前台页面后生效',
              type: 'success',
              customClass: 'mujian-message',
              duration: 2000,
              showClose: false
            });
          }
          return true;
        } catch (err) {
          if (err.status !== 401) {
            this.$message({
              message: err.message || '保存失败',
              type: 'error',
              customClass: 'mujian-message',
              duration: 2600,
              showClose: false
            });
          }
          return false;
        } finally {
          this.saving = false;
        }
      },
      exportHtml: async function () {
        if (this.exporting || this.saving) return;
        this.exporting = true;
        try {
          if (this.dirty) {
            var saved = await this.save(true);
            if (!saved) return;
          }
          var response = await fetch('/api/export', { credentials: 'same-origin', cache: 'no-store' });
          if (!response.ok) {
            var message = '导出失败';
            try {
              var info = await response.json();
              if (info && info.message) message = info.message;
            } catch (err) { /* ignore json errors */ }
            if (response.status === 401) {
              this.loggedIn = false;
              this.loginError = '登录已过期，请重新登录';
            }
            var exportError = new Error(message);
            exportError.status = response.status;
            throw exportError;
          }
          var blob = await response.blob();
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = '单页面.html';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
          this.$message({
            message: '已导出单页面.html，可以直接双击打开',
            type: 'success',
            customClass: 'mujian-message',
            duration: 2200,
            showClose: false
          });
        } catch (err) {
          if (err.status !== 401) {
            this.$message({
              message: err.message || '导出失败',
              type: 'error',
              customClass: 'mujian-message',
              duration: 2600,
              showClose: false
            });
          }
        } finally {
          this.exporting = false;
        }
      },
      renumberEpisodes: function () {
        var episodes = this.activeSeason.episodes;
        for (var i = 0; i < episodes.length; i += 1) {
          var ep = episodes[i];
          var newNumber = i + 1;
          if (/^第\s*\d+\s*集$/.test(ep.title)) ep.title = '第 ' + newNumber + ' 集';
          ep.number = newNumber;
        }
      },
      addEpisode: function (index) {
        var newNumber = index + 2;
        var newEpisode = {
          number: newNumber,
          title: '第 ' + newNumber + ' 集',
          links: LINK_NAMES.map(function (name) { return { name: name, url: '' }; })
        };
        this.activeSeason.episodes.splice(index + 1, 0, newEpisode);
        this.renumberEpisodes();
        if (!Number.isInteger(this.activeSeason.totalEpisodes) || this.activeSeason.totalEpisodes < this.activeSeason.episodes.length) {
          this.activeSeason.totalEpisodes = this.activeSeason.episodes.length;
        }
        var self = this;
        this.$nextTick(function () {
          var cards = self.$el.querySelectorAll('.episode-card');
          if (cards[index + 1]) cards[index + 1].scrollIntoView({ block: 'nearest' });
        });
      },
      removeEpisode: function (index) {
        if (index === 0) return;
        this.activeSeason.episodes.splice(index, 1);
        this.renumberEpisodes();
      },
      addSeason: function () {
        var used = this.form.seasons.map(function (season) { return String(season.name || '').trim(); });
        var n = this.form.seasons.length + 1;
        while (used.indexOf('第' + n + '季') !== -1) n += 1;
        this.form.seasons.push({
          name: '第' + n + '季',
          totalEpisodes: 1,
          episodes: [{
            number: 1,
            title: '第 1 集',
            links: LINK_NAMES.map(function (name) { return { name: name, url: '' }; })
          }]
        });
        this.activeSeasonIndex = this.form.seasons.length - 1;
      },
      removeSeason: function (index) {
        if (this.form.seasons.length <= 1) return;
        var season = this.form.seasons[index];
        if (!season) return;
        if (!window.confirm('删除「' + (season.name || '这一季') + '」及该季全部剧集？')) return;
        var wasActive = index === this.activeSeasonIndex;
        this.form.seasons.splice(index, 1);
        if (wasActive) this.activeSeasonIndex = Math.min(index, this.form.seasons.length - 1);
        else if (index < this.activeSeasonIndex) this.activeSeasonIndex -= 1;
      },
      onBeforeUnload: function (event) {
        if (this.dirty) {
          event.preventDefault();
          event.returnValue = '';
          return '';
        }
      }
    }
  });
})();
