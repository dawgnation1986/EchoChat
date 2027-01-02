const { withAppBuildGradle, withMainApplication, withProjectBuildGradle } = require('expo/config-plugins');

/**
 * 个推（GeTui）Android SDK 集成配置：
 * 1) root build.gradle 增加个推 Maven 仓库；
 * 2) app/build.gradle 写 GETUI_APPID 占位符（AAR manifest 使用 ${GETUI_APPID}）；
 * 3) MainApplication.onCreate 里初始化个推 SDK（进程被推送唤醒时也能初始化）。
 */
const GETUI_APP_ID = 'rZ32gRaB4e7tUbA9EuxAy2';

module.exports = function withGetui(config) {
  config = withProjectBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes('mvn.getui.com')) {
      const idx = src.indexOf('allprojects');
      const ridx = idx !== -1 ? src.indexOf('repositories', idx) : -1;
      const brace = ridx !== -1 ? src.indexOf('{', ridx) : -1;
      if (brace !== -1) {
        src =
          src.slice(0, brace + 1) +
          '\n        maven { url "https://mvn.getui.com/nexus/content/repositories/releases/" }' +
          src.slice(brace + 1);
      }
    }
    cfg.modResults.contents = src;
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes('GETUI_APPID')) {
      const idx = src.indexOf('defaultConfig {');
      const brace = idx !== -1 ? src.indexOf('{', idx) : -1;
      if (brace !== -1) {
        src =
          src.slice(0, brace + 1) +
          `\n        manifestPlaceholders["GETUI_APPID"] = "${GETUI_APP_ID}"` +
          src.slice(brace + 1);
      }
    }
    cfg.modResults.contents = src;
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes('GetuiBridge.init')) {
      const re = /super\.onCreate\(\)\s*;?/;
      if (re.test(src)) {
        src = src.replace(
          re,
          'super.onCreate();\n    expo.modules.echoxnative.GetuiBridge.init(this);\n    ',
        );
      }
      cfg.modResults.contents = src;
    }
    return cfg;
  });

  return config;
};
