(function () {
  'use strict';
  // 微信公众号二维码：把图片放到 assets/wechat-qr.png，再把下面的 '' 改成 'assets/wechat-qr.png'（或 base64 data URI）
  var QR_SRC = 'assets/wechat-qr.jpg';
  var dataset = window.MUJIAN_DATA || { series: [], updatedAt: '' };
  var series = dataset.series && dataset.series.length ? dataset.series[0] : null;

  function readSavedDriveFilter() {
    try {
      var saved = window.localStorage.getItem('mujian-drive-filter');
      if (saved === '全部' || saved === '百度' || saved === '夸克' || saved === '迅雷') return saved;
    } catch (err) { /* localStorage unavailable */ }
    return '全部';
  }

  new Vue({
    el: '#app',
    data: { dataset: dataset, series: series, activeSeasonIndex: 0, driveFilter: readSavedDriveFilter(), driveOptions: ['全部', '百度', '夸克', '迅雷'], qrOpen: false, qrSrc: QR_SRC },
    computed: {
      seasons: function () {
        if (!this.series) return [];
        if (Array.isArray(this.series.seasons) && this.series.seasons.length) return this.series.seasons;
        return [{ name: '第1季', episodes: Array.isArray(this.series.episodes) ? this.series.episodes : [] }];
      },
      activeSeason: function () {
        return this.seasons[this.activeSeasonIndex] || this.seasons[0] || { name: '', episodes: [] };
      },
      activeEpisodes: function () {
        return Array.isArray(this.activeSeason.episodes) ? this.activeSeason.episodes : [];
      },
      episodeCount: function () {
        return this.seasons.reduce(function (sum, season) {
          return sum + (Array.isArray(season.episodes) ? season.episodes.length : 0);
        }, 0);
      },
      latestText: function () {
        var season = this.seasons[this.seasons.length - 1];
        if (!season) return '';
        var eps = Array.isArray(season.episodes) ? season.episodes : [];
        if (!eps.length) return '';
        var name = String(season.name || ('第' + this.seasons.length + '季')).trim() || ('第' + this.seasons.length + '季');
        var total = Number(season.totalEpisodes);
        if (!Number.isInteger(total) || total < eps.length) total = eps.length;
        return name + ' 第 ' + eps.length + ' / ' + total + ' 集';
      },
      updatedAt: function () { return this.dataset.updatedAt || ''; },
      currentYear: function () { return new Date().getFullYear(); }
    },
    mounted: function () {
      var self = this;
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') self.qrOpen = false;
      });
    },
    methods: {
      reloadPage: function () {
        window.location.reload();
      },
      selectDrive: function (name) {
        if (this.driveOptions.indexOf(name) === -1) return;
        this.driveFilter = name;
        try { window.localStorage.setItem('mujian-drive-filter', name); } catch (err) { /* ignore */ }
      },
      visibleLinks: function (links) {
        var selected = this.driveFilter;
        var list = Array.isArray(links) ? links : [];
        if (selected === '全部') return list;
        return list.filter(function (link) { return link && link.name === selected; });
      },
      selectSeason: function (index) {
        if (this.seasons[index]) this.activeSeasonIndex = index;
      },
      seasonKeydown: function (event, index) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        var next = (index + (event.key === 'ArrowRight' ? 1 : this.seasons.length - 1)) % this.seasons.length;
        this.selectSeason(next);
        var self = this;
        this.$nextTick(function () {
          var tabs = self.$el.querySelectorAll('.season-tab');
          if (tabs[next]) tabs[next].focus();
        });
        event.preventDefault();
      },
      numberText: function (value) {
        var n = Number(value) || 0;
        return n < 10 ? '0' + n : String(n);
      },
      focusMain: function () {
        var main = document.getElementById('main');
        if (!main) return;
        main.focus({ preventScroll: true });
        main.scrollIntoView({ block: 'start' });
      },
      copyLink: function (link, episode) {
        if (!link || !link.url) {
          this.$message({ message: '这个链接还是空的', type: 'warning', customClass: 'mujian-message', duration: 1800, showClose: false });
          return;
        }
        this.copyAddress(link.url, '已复制：' + link.url);
      },
      copyAddress: async function (text, successMessage) {
        var copied = false;
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            copied = true;
          }
        } catch (err) {
          copied = false;
        }
        if (!copied) {
          try {
            var area = document.createElement('textarea');
            area.value = text;
            area.setAttribute('readonly', '');
            area.style.position = 'fixed';
            area.style.top = '-1000px';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            copied = document.execCommand('copy');
            document.body.removeChild(area);
          } catch (err) {
            copied = false;
          }
        }
        if (copied) {
          this.$message({ message: successMessage || '已复制到剪贴板', type: 'success', customClass: 'mujian-message', duration: 1800, showClose: false });
        } else {
          this.$message({ message: '复制失败，请手动选中地址复制', type: 'warning', customClass: 'mujian-message', duration: 2600, showClose: false });
        }
      }
    }
  });
})();
