import r from 'request';
import md5 from 'md5';
import fs from 'fs';
import shell from 'shelljs';

const URL = 'https://platform.joinposter.com/api/application.uploadPOSPlatformBundle?format=json';
const FILENAME = 'bundle.js';
const ENV_FILE = '.env';
const REQUIRED_ENV = ['APPLICATION_ID', 'APPLICATION_SECRET'];

const loadEnv = () => {
  try {
    process.loadEnvFile(ENV_FILE);
    return true;
  } catch (e) {
    if (e.code !== 'ENOENT') {
      throw e;
    }
    console.log(`File ${ENV_FILE} not found. Copy .env.example to ${ENV_FILE} and fill in your application credentials.`);
    return false;
  }
};

const findMissingEnv = (env) => REQUIRED_ENV.filter((name) => !env[name]?.trim());

const readManifest = () => {
  if (!loadEnv()) {
    return null;
  }

  const missing = findMissingEnv(process.env);

  if (missing.length) {
    console.log(`Missing required variables in ${ENV_FILE}: ${missing.join(', ')}`);
    return null;
  }

  return {
    applicationId: process.env.APPLICATION_ID.trim(),
    applicationSecret: process.env.APPLICATION_SECRET.trim(),
  };
};

(function () {
  const manifest = readManifest();

  if (!manifest) {
    process.exitCode = 1;
    return;
  }

  console.log('Started bundle build, you will see a message in a minute...');

  if (!shell.exec('yarn build')) {
    console.log('Error while preparing build');
    return;
  }

  fs.readFile(FILENAME, (err, buf) => {
    if (!err) {
      const fileMd5 = md5(buf),
        signParts = [
          manifest.applicationId,
          fileMd5,
          manifest.applicationSecret,
        ],
        sign = md5(signParts.join(':'));

      const formData = {
        application_id: manifest.applicationId,
        sign,
        bundle: fs.createReadStream(`./${FILENAME}`),
      };

      r.post({
        url: URL,
        formData,
      }, (err, response, body) => {
        if (!err) {
          try {
            body = JSON.parse(body);

            if (body.error) {
              throw new Error(JSON.stringify(body));
            }

            console.log('Bundle successfully sent to Poster');
          } catch (e) {
            console.log('Error while send bundle to Poster...');
            console.log(e);
          }
        } else {
          console.log('Error while send bundle to Poster...');
          console.log(err);
        }
      });
    } else {
      console.log(`Error while reading ${FILENAME}`);
      console.log(err);
    }
  });
}());
