/* global hexo */
'use strict';

/*
 * Incremental Git deployer.
 *
 * The stock hexo-deployer-git empties the whole .deploy_git directory before
 * copying public/ into it. On Windows, every deletion can end up in the
 * Recycle Bin, so a deploy of ~5,500 files creates ~5,500 recycle-bin entries.
 *
 * This deployer mirrors public/ into .deploy_git with robocopy /MIR instead:
 * unchanged files are left alone, and only files that disappeared from public/
 * are deleted. The .git directory is excluded from the mirror.
 */

const pathFn = require('path');
const fs = require('fs');
const { spawn } = require('hexo-util');
const parseConfig = require('hexo-deployer-git/lib/parse_config');

function robocopy(src, dst, excludeGit) {
  return new Promise((resolve, reject) => {
    const args = [
      src, dst, '/MIR', '/XD', excludeGit,
      '/NFL', '/NDL', '/NJH', '/NJS', '/NP',
      '/R:1', '/W:1', '/MT:8'
    ];
    const child = require('child_process').spawn('robocopy', args, {
      windowsHide: true,
      stdio: 'ignore'
    });
    child.on('error', reject);
    child.on('close', code => {
      // Robocopy uses 0-7 as success codes.
      if (code <= 7) return resolve(code);
      reject(new Error('robocopy failed with exit code ' + code));
    });
  });
}

hexo.extend.deployer.register('git-incremental', function(args) {
  const baseDir = this.base_dir;
  const deployDir = pathFn.join(baseDir, '.deploy_git');
  const publicDir = this.public_dir;
  const log = this.log;
  const verbose = !args.silent;
  const message = args.m || args.msg || args.message || 'Site updated';

  if (!args.repo && process.env.HEXO_DEPLOYER_REPO) {
    args.repo = process.env.HEXO_DEPLOYER_REPO;
  }
  if (!args.repo && !args.repository) {
    throw new Error('repo is required! Set deploy.repo in _config.yml');
  }

  function git() {
    return spawn('git', Array.prototype.slice.call(arguments), {
      cwd: deployDir,
      verbose,
      stdio: 'inherit'
    });
  }

  async function setup() {
    const userName = args.name || args.user || args.userName || '';
    const userEmail = args.email || args.userEmail || '';
    fs.mkdirSync(deployDir, { recursive: true });
    fs.writeFileSync(pathFn.join(deployDir, 'placeholder'), '');
    await git('init');
    if (userName) await git('config', 'user.name', userName);
    if (userEmail) await git('config', 'user.email', userEmail);
    await git('add', '-A');
    await git('commit', '-m', 'First commit');
  }

  return (async () => {
    if (!fs.existsSync(deployDir)) {
      log.info('Setting up Git deployment...');
      await setup();
    }

    log.info('Mirroring public folder into .deploy_git (incremental)...');
    await robocopy(publicDir, deployDir, pathFn.join(deployDir, '.git'));

    const repos = parseConfig(args);
    for (const repo of repos) {
      await git('add', '-A');
      try {
        await git('commit', '-m', message);
      } catch (e) {
        log.info('Nothing to commit.');
      }
      await git('push', repo.url, 'HEAD:' + repo.branch, '--force');
    }

    log.info('Deploy done: git-incremental');
  })();
});
