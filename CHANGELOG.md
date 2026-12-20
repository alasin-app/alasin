# Changelog

## [1.0.0](https://github.com/alasin-app/alasin/compare/v1.19.0...v1.0.0) (2026-12-20)


### ⚠ BREAKING CHANGES

* **authors:** a site that left author_field unset now gets author and author_id in new and saved posts, and Home's My drafts and My recent posts show only the signed-in user's posts instead of everyone's. Run npm run setup (it turns author_field on and reports it), and set author_field/author_id_field if the site's theme uses other field names.
* **drafts:** a site that marks posts as drafts with draft: true in its content folders no longer sees them as drafts in Alasin. Move them into the drafts folder (or remove the key) before updating.
* alasin.toml no longer accepts [users]. Run npm run setup to remove it automatically, or delete the [users] tables by hand. Everyone with write access to the site repository can log in.
* [users] allow no longer accepts author. Run npm run setup to update alasin.toml automatically, or delete the author entries by hand.
* [site] timezone is removed. Run npm run setup to update alasin.toml automatically, or delete the timezone line by hand.
* [drafts] storage is removed and [drafts] repo_dir is renamed to [drafts] dir. Upgrade: delete the storage line from alasin.toml and rename repo_dir to dir (or remove it to use the default "drafts").
* the value "private" of [drafts] storage is renamed to "r2".

### Features

* access from the site repository's collaborators ([#108](https://github.com/alasin-app/alasin/issues/108)) ([128bc28](https://github.com/alasin-app/alasin/commit/128bc283124c3d49f9672c2ac9d24a205ef3873c))
* add photos to drafts, resized in the browser ([#51](https://github.com/alasin-app/alasin/issues/51)) ([e5801f6](https://github.com/alasin-app/alasin/commit/e5801f6aebf6a5632ceb7e8d901d070ede6da6ba))
* add YouTube videos from the toolbar ([#69](https://github.com/alasin-app/alasin/issues/69)) ([6b5ab85](https://github.com/alasin-app/alasin/commit/6b5ab85f11a7a491afba849abd02958cae6e3aed))
* always keep drafts in the site repository ([#14](https://github.com/alasin-app/alasin/issues/14)) ([eb61506](https://github.com/alasin-app/alasin/commit/eb615069964a0fd57dd896ae5e8ae66411bc2c7b))
* archive and Bin folders in the configuration ([#77](https://github.com/alasin-app/alasin/issues/77)) ([fd6057a](https://github.com/alasin-app/alasin/commit/fd6057adb123320ed13e4b86c7f14f813374b687))
* attach PDF files to posts and pages ([#484](https://github.com/alasin-app/alasin/issues/484)) ([4347737](https://github.com/alasin-app/alasin/commit/43477379b901463bbef51623177a06facf92cbab)), closes [#464](https://github.com/alasin-app/alasin/issues/464)
* author and tag filters, tag suggestions ([#93](https://github.com/alasin-app/alasin/issues/93)) ([5816223](https://github.com/alasin-app/alasin/commit/5816223e4ca9c215299d11b61690b4752e9664d3))
* authors by full name ([#87](https://github.com/alasin-app/alasin/issues/87)) ([3c617c7](https://github.com/alasin-app/alasin/commit/3c617c7bd653af5a71413d99211bc55ad02446d1))
* **authors:** author settings always on ([#185](https://github.com/alasin-app/alasin/issues/185)) ([839d44c](https://github.com/alasin-app/alasin/commit/839d44c7167a0647aec800abcdaea31fde9bd710)), closes [#169](https://github.com/alasin-app/alasin/issues/169) [#166](https://github.com/alasin-app/alasin/issues/166)
* **authors:** identify authors by GitHub login in author_id ([#176](https://github.com/alasin-app/alasin/issues/176)) ([92ef6c1](https://github.com/alasin-app/alasin/commit/92ef6c111f29eeb3d0b4417298da8bd6de2d8ede)), closes [#167](https://github.com/alasin-app/alasin/issues/167) [#165](https://github.com/alasin-app/alasin/issues/165)
* **categories:** rename and move categories ([#330](https://github.com/alasin-app/alasin/issues/330)) ([a923367](https://github.com/alasin-app/alasin/commit/a92336761f3bcf8f0987c9e554ef48c3f7e1deba)), closes [#156](https://github.com/alasin-app/alasin/issues/156)
* choose between R2 and a repository directory for draft text ([57b8651](https://github.com/alasin-app/alasin/commit/57b86511c3f70e46ad627362efc25247ee9e2252))
* choose heading levels 2–5 from the toolbar ([#58](https://github.com/alasin-app/alasin/issues/58)) ([ec56261](https://github.com/alasin-app/alasin/commit/ec562615e66b1d678e28d5cb49af6ec10c44df13))
* **ci:** What's New written on the release PR, published after the release ([#372](https://github.com/alasin-app/alasin/issues/372)) ([d19a711](https://github.com/alasin-app/alasin/commit/d19a71173783a4c21318a3ab568e21145466bcd7))
* continue lists and quotes on Enter, and pick the cover from the draft's photos ([#49](https://github.com/alasin-app/alasin/issues/49)) ([244e7f7](https://github.com/alasin-app/alasin/commit/244e7f79bd72b642fb0d3854c182fa5e2cf40c6b))
* create and edit drafts in the app ([#48](https://github.com/alasin-app/alasin/issues/48)) ([b305670](https://github.com/alasin-app/alasin/commit/b30567092600e20c9708659c91ab111b9e2d0f20))
* delete orphaned media images via the Bin ([#233](https://github.com/alasin-app/alasin/issues/233)) ([4e8733b](https://github.com/alasin-app/alasin/commit/4e8733b44685e15ca4c81657b952010b53a094b0)), closes [#160](https://github.com/alasin-app/alasin/issues/160)
* delete to the Bin, recover, delete permanently, Empty Bin ([#106](https://github.com/alasin-app/alasin/issues/106)) ([eb2e6d1](https://github.com/alasin-app/alasin/commit/eb2e6d167256fc798ff54145860f9fb7b7acb013))
* **drafts:** publish unsaved changes in one commit ([#478](https://github.com/alasin-app/alasin/issues/478)) ([181506b](https://github.com/alasin-app/alasin/commit/181506bc1ded73cf13e7c6b44ded5cddfde6c0ff)), closes [#477](https://github.com/alasin-app/alasin/issues/477)
* **drafts:** remove the draft key ([#181](https://github.com/alasin-app/alasin/issues/181)) ([9af4509](https://github.com/alasin-app/alasin/commit/9af45097dee3db97c7d233204573a4c14b9a7729)), closes [#180](https://github.com/alasin-app/alasin/issues/180)
* edit published posts and pages ([#90](https://github.com/alasin-app/alasin/issues/90)) ([de71697](https://github.com/alasin-app/alasin/commit/de7169739a9908a229a7f922c8d107b08cfa7883))
* **editor:** add photos to galleries and edit picture texts ([d179c30](https://github.com/alasin-app/alasin/commit/d179c30132b25775ae371cf2ef41bfd53180c4cf))
* **editor:** add photos to galleries and edit picture texts ([df43a73](https://github.com/alasin-app/alasin/commit/df43a7393973921ae57d6ebb9b203b555c9f200b))
* **editor:** choose the author in the details ([#150](https://github.com/alasin-app/alasin/issues/150)) ([b047f07](https://github.com/alasin-app/alasin/commit/b047f076751235e6e6b61a98475e08eeaaebee90))
* **editor:** edit details in a sheet, compact summary in the page ([#146](https://github.com/alasin-app/alasin/issues/146)) ([38d7b96](https://github.com/alasin-app/alasin/commit/38d7b96908172597c51ad97ab8aa35e405cac645))
* **editor:** edit table cells in place with a table toolbar ([#521](https://github.com/alasin-app/alasin/issues/521)) ([bcab3fb](https://github.com/alasin-app/alasin/commit/bcab3fbc8e9c388c3a7cea0fe4af301069aa4360))
* **editor:** show and edit Markdown tables in rich mode ([#507](https://github.com/alasin-app/alasin/issues/507)) ([2927c69](https://github.com/alasin-app/alasin/commit/2927c69bda3b2f90ac5cd5e30cc59e893653ba3a)), closes [#440](https://github.com/alasin-app/alasin/issues/440)
* **editor:** show page bundle images, not editable ([#417](https://github.com/alasin-app/alasin/issues/417)) ([6572fda](https://github.com/alasin-app/alasin/commit/6572fdac7fa7bdac0e9cfea9ed98231754463f0e)), closes [#416](https://github.com/alasin-app/alasin/issues/416)
* Enter in a quote continues it line by line ([#59](https://github.com/alasin-app/alasin/issues/59)) ([3dd3d48](https://github.com/alasin-app/alasin/commit/3dd3d485218bce1b09cd569456c758800955c812))
* Enter in a quote starts a new paragraph inside the quote ([#54](https://github.com/alasin-app/alasin/issues/54)) ([5943d60](https://github.com/alasin-app/alasin/commit/5943d6027c3891d7e7f9e721a129e3aa5b8f4286))
* faster lists, several categories in the filter, all drafts ([#85](https://github.com/alasin-app/alasin/issues/85)) ([69a6a4a](https://github.com/alasin-app/alasin/commit/69a6a4a9d03b2aa0bed9249ce3e44f827718f923))
* filters on one line, build ID in the sidebar ([#95](https://github.com/alasin-app/alasin/issues/95)) ([b873943](https://github.com/alasin-app/alasin/commit/b873943013e7b53108483bafd428ee91deffb178))
* full names from GitHub profiles for every allowed user ([#88](https://github.com/alasin-app/alasin/issues/88)) ([85d1eaa](https://github.com/alasin-app/alasin/commit/85d1eaa95eec870eb8e7e190cfa52aa83dc22eff))
* hide the sidebar to icons only ([#71](https://github.com/alasin-app/alasin/issues/71)) ([366c7ad](https://github.com/alasin-app/alasin/commit/366c7ad0ee9b7a36c6f7249582d32c038a1e5fff))
* iOS-style app shell with login and account sheet ([f6976d7](https://github.com/alasin-app/alasin/commit/f6976d7e9c1d60335db87ea681123581210efe02))
* keep the environment badge in the hidden sidebar ([#73](https://github.com/alasin-app/alasin/issues/73)) ([87d3000](https://github.com/alasin-app/alasin/commit/87d3000b3bf21abb5171ae48c8e2c61979c57eaf))
* keep the original file name as the image base name ([06dea24](https://github.com/alasin-app/alasin/commit/06dea24d700ec94d29dcd6464a96293a2f3674d2))
* line breaks and quotes without Shift+Enter ([#60](https://github.com/alasin-app/alasin/issues/60)) ([4023e08](https://github.com/alasin-app/alasin/commit/4023e08595b85fbe418509c0c9d92c179c60d311))
* live-formatting editor on the Markdown, with a switch to raw Markdown ([#56](https://github.com/alasin-app/alasin/issues/56)) ([a73db98](https://github.com/alasin-app/alasin/commit/a73db98f1d47dc1061fb3a293ed07a5c582c6741))
* manage categories ([#116](https://github.com/alasin-app/alasin/issues/116)) ([d8cb411](https://github.com/alasin-app/alasin/commit/d8cb411fead8871d06e01d24bc56e8f6dfd566b9))
* Markdown switch as a toolbar button ([#63](https://github.com/alasin-app/alasin/issues/63)) ([226772d](https://github.com/alasin-app/alasin/commit/226772d3281e994c7d910f4ff0b76d93b76cff85))
* media library filter: All, Used, Orphaned ([#128](https://github.com/alasin-app/alasin/issues/128)) ([a186495](https://github.com/alasin-app/alasin/commit/a186495f644fe226fc0529b29fae4c23363df73d))
* media library, and reusing its photos in posts ([#124](https://github.com/alasin-app/alasin/issues/124)) ([ea33cb9](https://github.com/alasin-app/alasin/commit/ea33cb98bed10fbe341d1394f617cad10eb56af3))
* **media:** list attached files apart from photos, and bin orphaned ones ([#485](https://github.com/alasin-app/alasin/issues/485)) ([65646f1](https://github.com/alasin-app/alasin/commit/65646f162bde40e328cff304054b0c46fdf4fd2e)), closes [#464](https://github.com/alasin-app/alasin/issues/464)
* My drafts on the home screen ([#91](https://github.com/alasin-app/alasin/issues/91)) ([aa4507e](https://github.com/alasin-app/alasin/commit/aa4507e5f5bf89177ed8e58d03985ad5d2f9f4fa))
* My posts on the home screen ([#119](https://github.com/alasin-app/alasin/issues/119)) ([5744c6f](https://github.com/alasin-app/alasin/commit/5744c6f5c49a73c76e0e1f4606ff0f436e0c3a4e))
* nested categories, shown as a tree ([#80](https://github.com/alasin-app/alasin/issues/80)) ([347c137](https://github.com/alasin-app/alasin/commit/347c137d3e5671b267b0c4bdf2060c630a55f51f))
* nightly cleanup of the drafts bucket; Discard for never-saved drafts ([#107](https://github.com/alasin-app/alasin/issues/107)) ([46e7964](https://github.com/alasin-app/alasin/commit/46e7964af15e929f57cd2fc597dff3653eaa0837))
* no [users] section; access only from the site repository ([#110](https://github.com/alasin-app/alasin/issues/110)) ([9641879](https://github.com/alasin-app/alasin/commit/96418791cd64a9424a66abd057ce8385ec8be29f))
* no author option for users ([#89](https://github.com/alasin-app/alasin/issues/89)) ([0b0dafd](https://github.com/alasin-app/alasin/commit/0b0dafd13d36a4e9396bdcae385a3cedcf03c624))
* one editor at a time ([#97](https://github.com/alasin-app/alasin/issues/97)) ([e167450](https://github.com/alasin-app/alasin/commit/e167450f9980fd774390106065a78147507de701))
* open an archived post or page straight in its preview ([#518](https://github.com/alasin-app/alasin/issues/518)) ([91984d4](https://github.com/alasin-app/alasin/commit/91984d460817ca11d0ee151932ed09af2713ba37)), closes [#504](https://github.com/alasin-app/alasin/issues/504)
* optional access control with a GitHub organisation team ([#539](https://github.com/alasin-app/alasin/issues/539)) ([312b627](https://github.com/alasin-app/alasin/commit/312b62782403f7c54cfc8c39af164ed2100eeb12))
* page trees as drafts, published in one go ([#529](https://github.com/alasin-app/alasin/issues/529)) ([01ab76c](https://github.com/alasin-app/alasin/commit/01ab76c5cf33c4e4797d48a90ff31e9459a7ed54))
* **pages:** menu entries for pages, nested by parent page ([#474](https://github.com/alasin-app/alasin/issues/474)) ([1140114](https://github.com/alasin-app/alasin/commit/11401142be150cc749167a7a067c5237bdf5b92a))
* **pages:** pages under a parent page ([#466](https://github.com/alasin-app/alasin/issues/466)) ([ba926d7](https://github.com/alasin-app/alasin/commit/ba926d7b90b94933e9caa59646b02a0ef01431dd)), closes [#463](https://github.com/alasin-app/alasin/issues/463)
* **pages:** the Pages list as a tree ([#470](https://github.com/alasin-app/alasin/issues/470)) ([0669f5f](https://github.com/alasin-app/alasin/commit/0669f5fd2c3da0cfb47324c0924c017ea707fd36)), closes [#469](https://github.com/alasin-app/alasin/issues/469)
* pasting a YouTube link on its own line adds the video ([#70](https://github.com/alasin-app/alasin/issues/70)) ([2194e7f](https://github.com/alasin-app/alasin/commit/2194e7f7c578b80f99bd1f77fd0b27e65a34fd69))
* photo counts for every month in the media library ([#129](https://github.com/alasin-app/alasin/issues/129)) ([bc8365d](https://github.com/alasin-app/alasin/commit/bc8365d2da10324db803d955d4b95b01727ef3f7))
* Posts and Pages lists with search and filters ([#84](https://github.com/alasin-app/alasin/issues/84)) ([6973c4b](https://github.com/alasin-app/alasin/commit/6973c4bc3376b573e0c268ff6960859a4fc20c69))
* preview an archived page or post ([#514](https://github.com/alasin-app/alasin/issues/514)) ([abb5a8e](https://github.com/alasin-app/alasin/commit/abb5a8e9b508d6c0c3f891bed49299af1ec93280))
* publish drafts with their photos ([#78](https://github.com/alasin-app/alasin/issues/78)) ([96e80dc](https://github.com/alasin-app/alasin/commit/96e80dc70fa3f2debed951f3d8a2e4a4940806e4))
* read the site's posts and pages for lists and search ([#83](https://github.com/alasin-app/alasin/issues/83)) ([611a516](https://github.com/alasin-app/alasin/commit/611a5160246096d9d7898e5bf3a526a674ecab4c))
* **release:** sign release tags with gitsign ([#573](https://github.com/alasin-app/alasin/issues/573)) ([bb932d0](https://github.com/alasin-app/alasin/commit/bb932d084a334e56aa6b4c892332ee69ae4d85e7)), closes [#572](https://github.com/alasin-app/alasin/issues/572)
* remind the operator to rotate secrets ([#47](https://github.com/alasin-app/alasin/issues/47)) ([6a4b8ce](https://github.com/alasin-app/alasin/commit/6a4b8ce645790670c2f88fa75a30b6dd27e220a2))
* round-trip check for existing posts ([#82](https://github.com/alasin-app/alasin/issues/82)) ([472174d](https://github.com/alasin-app/alasin/commit/472174d071149806de344411362d494007565c74))
* save drafts to the site repository ([#44](https://github.com/alasin-app/alasin/issues/44)) ([5de6359](https://github.com/alasin-app/alasin/commit/5de6359ba84a254db24ad55ca4fb034b8a81eb8c))
* save without publishing, then publish all saved changes in one go ([#531](https://github.com/alasin-app/alasin/issues/531)) ([ff39c3e](https://github.com/alasin-app/alasin/commit/ff39c3ed7b711f6ba5b481a15a166f374e83ea40)), closes [#527](https://github.com/alasin-app/alasin/issues/527)
* **scripts:** create-site --remove and --remove-dev remove a site it made ([#295](https://github.com/alasin-app/alasin/issues/295)) ([0983cab](https://github.com/alasin-app/alasin/commit/0983cabfde93cd790e6adf5d488629fe358c37d8))
* **scripts:** create-site --reset-dev puts the dev site back to its sample content ([#292](https://github.com/alasin-app/alasin/issues/292)) ([209444a](https://github.com/alasin-app/alasin/commit/209444aa45c08c491c413d3a5feac230da882b15))
* **scripts:** create-site adds the dev site's sample content ([#286](https://github.com/alasin-app/alasin/issues/286)) ([a981242](https://github.com/alasin-app/alasin/commit/a981242c357ff7f2aa3a6aa0f2a5505401f35c39))
* **scripts:** create-site creates the buckets and the site repository ([#284](https://github.com/alasin-app/alasin/issues/284)) ([88a5586](https://github.com/alasin-app/alasin/commit/88a5586ac223879f0b86c92975e37cc3e1572612))
* **scripts:** create-site creates the site Worker and connects Workers Builds ([#285](https://github.com/alasin-app/alasin/issues/285)) ([e8c4b10](https://github.com/alasin-app/alasin/commit/e8c4b10e6f2912935f9c96c4350b8dda5a4b8194))
* **scripts:** create-site excludes the drafts, archive and Bin folders from site builds ([#536](https://github.com/alasin-app/alasin/issues/536)) ([8acce31](https://github.com/alasin-app/alasin/commit/8acce313fffc5092561c5cef6a064aea74671269)), closes [#530](https://github.com/alasin-app/alasin/issues/530)
* **scripts:** create-site makes a test site on its own domains, deployed by CI ([#327](https://github.com/alasin-app/alasin/issues/327)) ([ff1699e](https://github.com/alasin-app/alasin/commit/ff1699efac839271302beb5dd0172930c608e948)), closes [#326](https://github.com/alasin-app/alasin/issues/326)
* **scripts:** create-site plans a new site and warns about existing ones ([#269](https://github.com/alasin-app/alasin/issues/269)) ([6740f2f](https://github.com/alasin-app/alasin/commit/6740f2f01ce03edf0d775a7734695a039d343591)), closes [#253](https://github.com/alasin-app/alasin/issues/253)
* **scripts:** create-site recognises a site deployed under other names ([#279](https://github.com/alasin-app/alasin/issues/279)) ([2c82e14](https://github.com/alasin-app/alasin/commit/2c82e141e13c4008ae37128896b488f3fed140c5)), closes [#278](https://github.com/alasin-app/alasin/issues/278)
* **scripts:** create-site sets up Alasin itself ([#289](https://github.com/alasin-app/alasin/issues/289)) ([af4122e](https://github.com/alasin-app/alasin/commit/af4122e988f8138741d7574f942c3b6cf1a1a6db))
* **scripts:** deployments/ folder and --site for several sites ([#264](https://github.com/alasin-app/alasin/issues/264)) ([324059b](https://github.com/alasin-app/alasin/commit/324059b1e4def4eee253d923c9294bef87dfc70c)), closes [#263](https://github.com/alasin-app/alasin/issues/263)
* **scripts:** dev sample content for create-site ([#283](https://github.com/alasin-app/alasin/issues/283)) ([a9eb9c5](https://github.com/alasin-app/alasin/commit/a9eb9c535736e3dd399f27efe258d67978af8b66))
* **scripts:** npm run screenshots takes the app's screenshots for alasin.app ([#354](https://github.com/alasin-app/alasin/issues/354)) ([555074b](https://github.com/alasin-app/alasin/commit/555074b8e8b1546f4871ac4d5855ff94748dc05f))
* **scripts:** sample stock images with credits for dev sites ([#282](https://github.com/alasin-app/alasin/issues/282)) ([fbd3205](https://github.com/alasin-app/alasin/commit/fbd32052108447c3b1e963e49f9eb4bfab68d570)), closes [#259](https://github.com/alasin-app/alasin/issues/259)
* **scripts:** screenshots of What's New features, stored as in Media ([#365](https://github.com/alasin-app/alasin/issues/365)) ([f823ed8](https://github.com/alasin-app/alasin/commit/f823ed8de6a6728b1b359a6ac6b716aa83ae179e))
* **scripts:** screenshots show the test site's photos in Media ([#355](https://github.com/alasin-app/alasin/issues/355)) ([76fdeff](https://github.com/alasin-app/alasin/commit/76fdeff1a59a2b7137bebe6d5720162efd6ef840))
* **scripts:** setup adds sites to a deployment, documented ([#382](https://github.com/alasin-app/alasin/issues/382)) ([e6fe95c](https://github.com/alasin-app/alasin/commit/e6fe95c1a5a494f97e8f33eeea4b02e5d93cdfb9)), closes [#325](https://github.com/alasin-app/alasin/issues/325)
* **scripts:** skeleton Hugo site on PaperMod for create-site ([#281](https://github.com/alasin-app/alasin/issues/281)) ([4de2618](https://github.com/alasin-app/alasin/commit/4de2618654e70b3a3100e910af8e80ed382c57f0)), closes [#254](https://github.com/alasin-app/alasin/issues/254)
* setup adds new configuration sections to alasin.toml ([#79](https://github.com/alasin-app/alasin/issues/79)) ([cf85420](https://github.com/alasin-app/alasin/commit/cf85420f263d07d26a0400ca4efa85a4ba097b19))
* setup adds new options to existing sections of alasin.toml ([#111](https://github.com/alasin-app/alasin/issues/111)) ([80677e0](https://github.com/alasin-app/alasin/commit/80677e060ea5ff5a30eff463964a4734b35f4360))
* setup, build, dev and deploy commands ([fa75009](https://github.com/alasin-app/alasin/commit/fa75009fb980eedab66ce51cfd8636d3252f8d32))
* **setup:** year folders and dated post addresses for new sites ([#201](https://github.com/alasin-app/alasin/issues/201)) ([bbbbf51](https://github.com/alasin-app/alasin/commit/bbbbf51399b2cdf37b261c3c0527b98a263c7b83)), closes [#199](https://github.com/alasin-app/alasin/issues/199)
* show authors and who last changed each post ([#86](https://github.com/alasin-app/alasin/issues/86)) ([bb5ede9](https://github.com/alasin-app/alasin/commit/bb5ede90a76bbe3910852a3ff8af195c734a6f16))
* sidebar hide/show button at the bottom of the sidebar ([#72](https://github.com/alasin-app/alasin/issues/72)) ([1fdea2d](https://github.com/alasin-app/alasin/commit/1fdea2df42edc8d67c7aa7d40c8b0f46514f11bf))
* **skeleton:** Blowfish theme, with the main menu following the page tree ([#476](https://github.com/alasin-app/alasin/issues/476)) ([b1098a9](https://github.com/alasin-app/alasin/commit/b1098a9be277cc7c86fda755a66138291a6fee07)), closes [#472](https://github.com/alasin-app/alasin/issues/472)
* store draft images in the private drafts bucket ([#45](https://github.com/alasin-app/alasin/issues/45)) ([f4d35da](https://github.com/alasin-app/alasin/commit/f4d35da7e0ebf9bf8104c1d50a29ee3600b6702e))
* store post dates in UTC and show them in the browser's time zone ([#50](https://github.com/alasin-app/alasin/issues/50)) ([b015a17](https://github.com/alasin-app/alasin/commit/b015a171348240bb3792cc17d6b397b2f5d6df03))
* tell when a new version of the app is deployed ([#94](https://github.com/alasin-app/alasin/issues/94)) ([f848de6](https://github.com/alasin-app/alasin/commit/f848de63dc4e8e4abdd03b58e92a8ccd26a5c737))
* **test-runs:** mark failed and fixed checks from bug sub-issues ([#224](https://github.com/alasin-app/alasin/issues/224)) ([941ac40](https://github.com/alasin-app/alasin/commit/941ac4045f6eed92d66f1f07685bbab16cfdc688)), closes [#223](https://github.com/alasin-app/alasin/issues/223)
* tidy up empty list items and quote lines when saving a draft ([#53](https://github.com/alasin-app/alasin/issues/53)) ([ddd4d55](https://github.com/alasin-app/alasin/commit/ddd4d55e40f2e7d564a97a7936e0c7beef90a175))
* unpublish, archive and republish ([#101](https://github.com/alasin-app/alasin/issues/101)) ([2c84a68](https://github.com/alasin-app/alasin/commit/2c84a683cfeaf070c99b30a57c5b7d59c1670f3c))
* Users section and README on users and access ([#104](https://github.com/alasin-app/alasin/issues/104)) ([c5d7750](https://github.com/alasin-app/alasin/commit/c5d775080cd39b7621e80a18704c6b9e2833f241))
* **users:** invite and remove people on GitHub from Users ([#208](https://github.com/alasin-app/alasin/issues/208)) ([e74522e](https://github.com/alasin-app/alasin/commit/e74522e52a2cf4c9a8abcb9a7808def9081b54a3)), closes [#207](https://github.com/alasin-app/alasin/issues/207)
* **users:** show newly accepted collaborators right away ([#232](https://github.com/alasin-app/alasin/issues/232)) ([eca3f7a](https://github.com/alasin-app/alasin/commit/eca3f7ade20eaa348508120d3d3a7ae598b937fa))
* validated alasin.toml configuration schema ([9825db1](https://github.com/alasin-app/alasin/commit/9825db1fece49c7c306f5a9e34d61d014c891fcd))
* **web:** a link to alasin.app next to the version in the sidebar ([#366](https://github.com/alasin-app/alasin/issues/366)) ([f2699be](https://github.com/alasin-app/alasin/commit/f2699be9ee4ba487ac7c03363460b1da01def2d2)), closes [#364](https://github.com/alasin-app/alasin/issues/364)
* **web:** New post and New page buttons in the Posts and Pages lists ([#528](https://github.com/alasin-app/alasin/issues/528)) ([d87b5fd](https://github.com/alasin-app/alasin/commit/d87b5fdc8696a1dc11b7ed8a2b76ccfa3a8aade8)), closes [#467](https://github.com/alasin-app/alasin/issues/467)
* **web:** posts oldest first, and lists in their address to share ([#401](https://github.com/alasin-app/alasin/issues/401)) ([cbb8fda](https://github.com/alasin-app/alasin/commit/cbb8fda7de21d3a8d74954e69b8f79d738427271))
* **web:** the app works with a deployment's sites ([#379](https://github.com/alasin-app/alasin/issues/379)) ([ae89af2](https://github.com/alasin-app/alasin/commit/ae89af2a532ef54bd0634064c9d3d148429f3040)), closes [#325](https://github.com/alasin-app/alasin/issues/325)
* worker with GitHub login, sessions and security headers ([7a57e8a](https://github.com/alasin-app/alasin/commit/7a57e8ab54d3ccada74de61dc9ed6611e6c6e478))
* **worker:** one deployment serves several sites ([#378](https://github.com/alasin-app/alasin/issues/378)) ([c0f9a69](https://github.com/alasin-app/alasin/commit/c0f9a69b5d83b3c262ee28263020af7a7f16e0ea))
* year headings in the media library ([#125](https://github.com/alasin-app/alasin/issues/125)) ([05d484e](https://github.com/alasin-app/alasin/commit/05d484e4f156921a5e736dfffa12ddaf4adefedc))


### Bug Fixes

* accept bare hostnames in setup's URL questions ([#16](https://github.com/alasin-app/alasin/issues/16)) ([2bccdc0](https://github.com/alasin-app/alasin/commit/2bccdc0b1c22705c3b660f485ea49771825cba6e))
* **auth:** always show GitHub's account picker on login ([#492](https://github.com/alasin-app/alasin/issues/492)) ([6794785](https://github.com/alasin-app/alasin/commit/67947857fc318ed854220d2905d6a8c450a98e5a)), closes [#465](https://github.com/alasin-app/alasin/issues/465)
* **categories:** posts listing a category by name count as using it; the edit sheet keeps its mode ([#335](https://github.com/alasin-app/alasin/issues/335)) ([4e0586e](https://github.com/alasin-app/alasin/commit/4e0586e3e9d0e19df0013191485e71e13be25b2b)), closes [#333](https://github.com/alasin-app/alasin/issues/333) [#334](https://github.com/alasin-app/alasin/issues/334)
* **ci:** releases deploy production from the release workflow ([#358](https://github.com/alasin-app/alasin/issues/358)) ([63985d4](https://github.com/alasin-app/alasin/commit/63985d46f35e88bd0a99201075016099b8853a44))
* **ci:** the release's wiki job can push to the wiki ([#376](https://github.com/alasin-app/alasin/issues/376)) ([2639563](https://github.com/alasin-app/alasin/commit/2639563833e1ee46e88473d856427494ecc11e43)), closes [#370](https://github.com/alasin-app/alasin/issues/370)
* compile the configuration into the Worker, so three or more sites deploy ([#433](https://github.com/alasin-app/alasin/issues/433)) ([b0f9ae8](https://github.com/alasin-app/alasin/commit/b0f9ae8ebe10b92b70d11234ab1c66407f7b5682)), closes [#432](https://github.com/alasin-app/alasin/issues/432)
* create the GitHub App as public so every listed user can sign in ([#99](https://github.com/alasin-app/alasin/issues/99)) ([6eb05c9](https://github.com/alasin-app/alasin/commit/6eb05c9296d5f0e54f684108137117189bc6fe51))
* **deps:** clear the high and critical npm audit findings ([#445](https://github.com/alasin-app/alasin/issues/445)) ([091e2e7](https://github.com/alasin-app/alasin/commit/091e2e73c25d672d82d3cde7d1fe0696a98f7965)), closes [#444](https://github.com/alasin-app/alasin/issues/444)
* **deps:** update hono to 4.13.23 for its security fixes ([#449](https://github.com/alasin-app/alasin/issues/449)) ([64240a5](https://github.com/alasin-app/alasin/commit/64240a51776b0bb18573aecb7dc99c30b75bfb37)), closes [#448](https://github.com/alasin-app/alasin/issues/448)
* don't repeat the badge and avatar above the content on wide screens ([#34](https://github.com/alasin-app/alasin/issues/34)) ([daa9334](https://github.com/alasin-app/alasin/commit/daa933468b9127e7b07d5c332ae060112be021e8))
* don't serve avatars cached at the edge under the old one-day rule ([#247](https://github.com/alasin-app/alasin/issues/247)) ([ab35039](https://github.com/alasin-app/alasin/commit/ab35039d35068ca1dc295997d6db955a481fad9f))
* end lists and quotes on Enter with iOS keyboards ([#52](https://github.com/alasin-app/alasin/issues/52)) ([8cb9a6e](https://github.com/alasin-app/alasin/commit/8cb9a6ecd8e83f9f6629efb1d1499d2a2e6b0a65))
* every site's photos show; sites gained after signing in appear; setup installs a new app on every site ([#388](https://github.com/alasin-app/alasin/issues/388)) ([1d08e4f](https://github.com/alasin-app/alasin/commit/1d08e4fc65c77c5cb43541ff55a00a9765b19bc3))
* exact category filter, rename on new address, warn about a taken address ([#92](https://github.com/alasin-app/alasin/issues/92)) ([2a80ee5](https://github.com/alasin-app/alasin/commit/2a80ee52f137020028f8d6eb23b03926168f9f87))
* fast typing no longer pushes characters past the cursor ([#122](https://github.com/alasin-app/alasin/issues/122)) ([ad8bfd7](https://github.com/alasin-app/alasin/commit/ad8bfd7953c4831f4ecfcb5cf99a6f08ef5c6a19))
* Home says My recent posts ([#127](https://github.com/alasin-app/alasin/issues/127)) ([eca28b9](https://github.com/alasin-app/alasin/commit/eca28b91504c84ec7024a3517992d7dc274376a8))
* **home:** keep other people's saved drafts out of Only on this device ([#200](https://github.com/alasin-app/alasin/issues/200)) ([c698633](https://github.com/alasin-app/alasin/commit/c69863354525bff4dc986eaafe54ac3cfc59e11e)), closes [#198](https://github.com/alasin-app/alasin/issues/198)
* **install:** Cloudflare's GitHub app on the repository's owner, and wait for GitHub ([#312](https://github.com/alasin-app/alasin/issues/312)) ([964689d](https://github.com/alasin-app/alasin/commit/964689da98d65a365d55de7fadc8f4a95aee506f))
* keep the editor toolbar in view with the on-screen keyboard ([#68](https://github.com/alasin-app/alasin/issues/68)) ([bf325ea](https://github.com/alasin-app/alasin/commit/bf325ea35a78f6306c4cad45b255e5121e55c1f3))
* lists show who is editing within seconds ([#103](https://github.com/alasin-app/alasin/issues/103)) ([cb0765a](https://github.com/alasin-app/alasin/commit/cb0765a83a114b4778e12301388e27279356592d))
* **lists:** read the list again when the site settings change ([#162](https://github.com/alasin-app/alasin/issues/162)) ([5555425](https://github.com/alasin-app/alasin/commit/55554259cdedae3f6bd191909337fa3be5b8b1e1))
* Media's used and orphaned counts follow saved changes ([#131](https://github.com/alasin-app/alasin/issues/131)) ([f2a99bf](https://github.com/alasin-app/alasin/commit/f2a99bfd94e29206fef66a3174376757f3372450))
* **media:** count images used anywhere in the content folder ([#237](https://github.com/alasin-app/alasin/issues/237)) ([a47d555](https://github.com/alasin-app/alasin/commit/a47d555d4956d29c360574c2ebdb30b6c824a55f))
* no blank page after a new deployment ([#55](https://github.com/alasin-app/alasin/issues/55)) ([972540a](https://github.com/alasin-app/alasin/commit/972540a23fb1a166a3ce3840372b8d9b9750f77e))
* no empty band above the title on wide screens ([#120](https://github.com/alasin-app/alasin/issues/120)) ([43143f9](https://github.com/alasin-app/alasin/commit/43143f97a4526e6677ea29da3eebea10c0e8c46c))
* notice a freed or taken-over edit lock within seconds ([#102](https://github.com/alasin-app/alasin/issues/102)) ([346b03f](https://github.com/alasin-app/alasin/commit/346b03fac0efe2b844ed4c1cfb216db6a8c14b3f))
* refuse to republish a page whose parent page is gone, offer it as a draft ([#532](https://github.com/alasin-app/alasin/issues/532)) ([fc56d4d](https://github.com/alasin-app/alasin/commit/fc56d4da0a4725aec455e7b376dd4e18163c52ce)), closes [#515](https://github.com/alasin-app/alasin/issues/515)
* remove the unused [preview] css_url option ([#517](https://github.com/alasin-app/alasin/issues/517)) ([e9c6255](https://github.com/alasin-app/alasin/commit/e9c62553f6a0b7eeac45683b060407ed7e1ed73d)), closes [#516](https://github.com/alasin-app/alasin/issues/516)
* right-align the date in the details form on iOS and iPadOS ([#62](https://github.com/alasin-app/alasin/issues/62)) ([5b3fb1f](https://github.com/alasin-app/alasin/commit/5b3fb1f7acba6ad468455a1661a04a3c77978137))
* **scripts:** create-site checks domains through Cloudflare, not the local resolver ([#297](https://github.com/alasin-app/alasin/issues/297)) ([9b2888b](https://github.com/alasin-app/alasin/commit/9b2888b91cce776ac1fa16be2c882ef2a954f354))
* **scripts:** create-site run again sets the build watch paths of a finished site ([#537](https://github.com/alasin-app/alasin/issues/537)) ([5a16165](https://github.com/alasin-app/alasin/commit/5a16165b1f5eef0a76735615cb823e546c6d5539))
* **scripts:** create-site says what's already done on a re-run ([#288](https://github.com/alasin-app/alasin/issues/288)) ([3de6072](https://github.com/alasin-app/alasin/commit/3de6072814d226e78f1da6c6a3bc1ba4c06cb09e))
* **scripts:** escape fully where code scanning found it incomplete ([#322](https://github.com/alasin-app/alasin/issues/322)) ([8e87e93](https://github.com/alasin-app/alasin/commit/8e87e93d4121432955cd618487158c735e553fa1))
* **security:** a pending change can't take a draft's ID ([#543](https://github.com/alasin-app/alasin/issues/543)) ([#552](https://github.com/alasin-app/alasin/issues/552)) ([05df802](https://github.com/alasin-app/alasin/commit/05df80289f5fcbd41b1ada83aaee9f158bcb2b4c))
* **security:** edit locks on every save, and editId can't name a draft ([#215](https://github.com/alasin-app/alasin/issues/215)) ([4d6d8a8](https://github.com/alasin-app/alasin/commit/4d6d8a849885b1b9f9f4ba327436dcb769dd912b)), closes [#214](https://github.com/alasin-app/alasin/issues/214)
* **security:** production deploys only an existing release tag ([#548](https://github.com/alasin-app/alasin/issues/548)) ([#557](https://github.com/alasin-app/alasin/issues/557)) ([e01475c](https://github.com/alasin-app/alasin/commit/e01475c241ea849fe4861dc7d6b47cb68118359f))
* **security:** refuse GPS in XMP and remove a GIF's metadata ([#546](https://github.com/alasin-app/alasin/issues/546)) ([#555](https://github.com/alasin-app/alasin/issues/555)) ([28cabc9](https://github.com/alasin-app/alasin/commit/28cabc9050f3feccf822a1903eb4461f1bab5d62))
* **security:** serve draft and Bin files by their extension's type ([#545](https://github.com/alasin-app/alasin/issues/545)) ([#554](https://github.com/alasin-app/alasin/issues/554)) ([27dd2b3](https://github.com/alasin-app/alasin/commit/27dd2b30ffec8861fa8a0e6effb4c92c863bc383))
* **security:** the Media Bin never overwrites what appears meanwhile ([#544](https://github.com/alasin-app/alasin/issues/544)) ([#553](https://github.com/alasin-app/alasin/issues/553)) ([6bc21d8](https://github.com/alasin-app/alasin/commit/6bc21d8a5b0d189333239b600433d5fb90a05fd3))
* **security:** the Worker refuses to delete media the content uses ([#547](https://github.com/alasin-app/alasin/issues/547)) ([#556](https://github.com/alasin-app/alasin/issues/556)) ([7cadaeb](https://github.com/alasin-app/alasin/commit/7cadaeb467646868cccff89646d0ebf1100c8865))
* setup confirms the Worker name, branch and badge of a deployment ([#25](https://github.com/alasin-app/alasin/issues/25)) ([0af16a7](https://github.com/alasin-app/alasin/commit/0af16a7843c182fbe6a2d776e3c6ec4c68db2af7))
* setup doesn't ask about a user list ([#109](https://github.com/alasin-app/alasin/issues/109)) ([86e2e28](https://github.com/alasin-app/alasin/commit/86e2e28f5586b32a46e2d343fe9a3695328bd6bc))
* setup doesn't repeat where access is managed ([#117](https://github.com/alasin-app/alasin/issues/117)) ([00bbd8c](https://github.com/alasin-app/alasin/commit/00bbd8c8cf67f3ecd571ab27bca4f94799eecf33))
* setup no longer reads secrets from .dev.vars ([#35](https://github.com/alasin-app/alasin/issues/35)) ([11764b4](https://github.com/alasin-app/alasin/commit/11764b4f4dc4ae37f1607fbf61289fca641648ae))
* setup reuses GitHub App credentials from .dev.vars for an environment ([#29](https://github.com/alasin-app/alasin/issues/29)) ([18e211b](https://github.com/alasin-app/alasin/commit/18e211b5563b7b0eee4cfc3a8c53cf7f5ae29968))
* setup updates alasin.toml files from older versions ([#20](https://github.com/alasin-app/alasin/issues/20)) ([b5eb6c8](https://github.com/alasin-app/alasin/commit/b5eb6c8dfa6440fdcf479945ce9992024e15d23c))
* **setup:** write configuration files in plain ASCII ([#170](https://github.com/alasin-app/alasin/issues/170)) ([949c1b8](https://github.com/alasin-app/alasin/commit/949c1b830a6a4c7746db521ccc3cff37bb37f18b))
* show a Logging out screen right after confirming logout ([#46](https://github.com/alasin-app/alasin/issues/46)) ([987dbbe](https://github.com/alasin-app/alasin/commit/987dbbee07de8a10c49fdd113c1e2419b560003e))
* show a new GitHub avatar within minutes instead of up to two days ([eca3f7a](https://github.com/alasin-app/alasin/commit/eca3f7ade20eaa348508120d3d3a7ae598b937fa))
* show horizontal rules as a line in the editor ([#57](https://github.com/alasin-app/alasin/issues/57)) ([7fa06e6](https://github.com/alasin-app/alasin/commit/7fa06e64295ca5988b83450c1e792127dd0c7fbd))
* **site:** adm-zip 0.6.1 in the site skeleton (Dependabot alerts) ([#349](https://github.com/alasin-app/alasin/issues/349)) ([0c58e41](https://github.com/alasin-app/alasin/commit/0c58e413f377bfd382ddaee101155b378edadbb5))
* **site:** tar 8 in the site skeleton (Dependabot alerts) ([#451](https://github.com/alasin-app/alasin/issues/451)) ([59a9f07](https://github.com/alasin-app/alasin/commit/59a9f073d859bcac3271f520a9036290f8cbe066)), closes [#450](https://github.com/alasin-app/alasin/issues/450)
* **site:** top-level pages in the site's main menu ([#313](https://github.com/alasin-app/alasin/issues/313)) ([138f7e8](https://github.com/alasin-app/alasin/commit/138f7e80e7a96f0cc2aa9d0fc6c62d45cafb0d01))
* **skeleton:** install Hugo through hugo-bin instead of hugo-extended ([#459](https://github.com/alasin-app/alasin/issues/459)) ([a1a2c74](https://github.com/alasin-app/alasin/commit/a1a2c741b9180b82750d05c6e1c90f85e0e851ef)), closes [#458](https://github.com/alasin-app/alasin/issues/458)
* stop when npm swallows the options of setup, build, dev or deploy ([#24](https://github.com/alasin-app/alasin/issues/24)) ([47a2b8b](https://github.com/alasin-app/alasin/commit/47a2b8bb60f2a1c5370b30e9017d2c4eb273e993))
* suggest the media bucket's name for the drafts bucket ([#32](https://github.com/alasin-app/alasin/issues/32)) ([bfc6ac4](https://github.com/alasin-app/alasin/commit/bfc6ac40d01008c119896cc3073d7c22fb78309e))
* turn off the workers.dev address when the app has a custom domain ([#38](https://github.com/alasin-app/alasin/issues/38)) ([d79da86](https://github.com/alasin-app/alasin/commit/d79da868fcbfda2f058d97079aa9d483c75649f5))
* turn off Workers preview URLs on deploy ([#33](https://github.com/alasin-app/alasin/issues/33)) ([d6a4192](https://github.com/alasin-app/alasin/commit/d6a41922e63f3ae1a00d0bd5be0ff7888d72b789))
* **wiki:** the What's New page is titled What's New ([#371](https://github.com/alasin-app/alasin/issues/371)) ([76a20df](https://github.com/alasin-app/alasin/commit/76a20df1d4c95031b23fd7053a6638bc8261084a)), closes [#369](https://github.com/alasin-app/alasin/issues/369)


### Documentation

* record manual check 5.13 ([#133](https://github.com/alasin-app/alasin/issues/133)) ([42d1ec4](https://github.com/alasin-app/alasin/commit/42d1ec4c4098d75f5331b2cc572c67c1626d5353))


### Miscellaneous

* release 1.0.0 ([#186](https://github.com/alasin-app/alasin/issues/186)) ([69dd1ae](https://github.com/alasin-app/alasin/commit/69dd1ae21b4c874f5a90545f1702e1a8cdb6c8d1))


### CI

* release pre-releases as 1.0.0-pre.N ([#137](https://github.com/alasin-app/alasin/issues/137)) ([4cc1e13](https://github.com/alasin-app/alasin/commit/4cc1e13b2c0e680d97cce515be159a2cf0e12975))

## [1.19.0](https://github.com/alasin-app/alasin/compare/v1.18.1...v1.19.0) (2026-12-20)


### Features

* **release:** sign release tags with gitsign ([#573](https://github.com/alasin-app/alasin/issues/573)) ([bb932d0](https://github.com/alasin-app/alasin/commit/bb932d084a334e56aa6b4c892332ee69ae4d85e7)), closes [#572](https://github.com/alasin-app/alasin/issues/572)

## [1.18.1](https://github.com/alasin-app/alasin/compare/v1.18.0...v1.18.1) (2026-12-20)


### Bug Fixes

* **security:** a pending change can't take a draft's ID ([#543](https://github.com/alasin-app/alasin/issues/543)) ([#552](https://github.com/alasin-app/alasin/issues/552)) ([05df802](https://github.com/alasin-app/alasin/commit/05df80289f5fcbd41b1ada83aaee9f158bcb2b4c))
* **security:** production deploys only an existing release tag ([#548](https://github.com/alasin-app/alasin/issues/548)) ([#557](https://github.com/alasin-app/alasin/issues/557)) ([e01475c](https://github.com/alasin-app/alasin/commit/e01475c241ea849fe4861dc7d6b47cb68118359f))
* **security:** refuse GPS in XMP and remove a GIF's metadata ([#546](https://github.com/alasin-app/alasin/issues/546)) ([#555](https://github.com/alasin-app/alasin/issues/555)) ([28cabc9](https://github.com/alasin-app/alasin/commit/28cabc9050f3feccf822a1903eb4461f1bab5d62))
* **security:** serve draft and Bin files by their extension's type ([#545](https://github.com/alasin-app/alasin/issues/545)) ([#554](https://github.com/alasin-app/alasin/issues/554)) ([27dd2b3](https://github.com/alasin-app/alasin/commit/27dd2b30ffec8861fa8a0e6effb4c92c863bc383))
* **security:** the Media Bin never overwrites what appears meanwhile ([#544](https://github.com/alasin-app/alasin/issues/544)) ([#553](https://github.com/alasin-app/alasin/issues/553)) ([6bc21d8](https://github.com/alasin-app/alasin/commit/6bc21d8a5b0d189333239b600433d5fb90a05fd3))
* **security:** the Worker refuses to delete media the content uses ([#547](https://github.com/alasin-app/alasin/issues/547)) ([#556](https://github.com/alasin-app/alasin/issues/556)) ([7cadaeb](https://github.com/alasin-app/alasin/commit/7cadaeb467646868cccff89646d0ebf1100c8865))

## [1.18.0](https://github.com/alasin-app/alasin/compare/v1.17.0...v1.18.0) (2026-12-20)


### Features

* optional access control with a GitHub organisation team ([#539](https://github.com/alasin-app/alasin/issues/539)) ([312b627](https://github.com/alasin-app/alasin/commit/312b62782403f7c54cfc8c39af164ed2100eeb12))
* **scripts:** create-site excludes the drafts, archive and Bin folders from site builds ([#536](https://github.com/alasin-app/alasin/issues/536)) ([8acce31](https://github.com/alasin-app/alasin/commit/8acce313fffc5092561c5cef6a064aea74671269)), closes [#530](https://github.com/alasin-app/alasin/issues/530)


### Bug Fixes

* **scripts:** create-site run again sets the build watch paths of a finished site ([#537](https://github.com/alasin-app/alasin/issues/537)) ([5a16165](https://github.com/alasin-app/alasin/commit/5a16165b1f5eef0a76735615cb823e546c6d5539))

## [1.17.0](https://github.com/alasin-app/alasin/compare/v1.16.0...v1.17.0) (2026-12-19)


### Features

* page trees as drafts, published in one go ([#529](https://github.com/alasin-app/alasin/issues/529)) ([01ab76c](https://github.com/alasin-app/alasin/commit/01ab76c5cf33c4e4797d48a90ff31e9459a7ed54))
* save without publishing, then publish all saved changes in one go ([#531](https://github.com/alasin-app/alasin/issues/531)) ([ff39c3e](https://github.com/alasin-app/alasin/commit/ff39c3ed7b711f6ba5b481a15a166f374e83ea40)), closes [#527](https://github.com/alasin-app/alasin/issues/527)
* **web:** New post and New page buttons in the Posts and Pages lists ([#528](https://github.com/alasin-app/alasin/issues/528)) ([d87b5fd](https://github.com/alasin-app/alasin/commit/d87b5fdc8696a1dc11b7ed8a2b76ccfa3a8aade8)), closes [#467](https://github.com/alasin-app/alasin/issues/467)


### Bug Fixes

* refuse to republish a page whose parent page is gone, offer it as a draft ([#532](https://github.com/alasin-app/alasin/issues/532)) ([fc56d4d](https://github.com/alasin-app/alasin/commit/fc56d4da0a4725aec455e7b376dd4e18163c52ce)), closes [#515](https://github.com/alasin-app/alasin/issues/515)

## [1.16.0](https://github.com/alasin-app/alasin/compare/v1.15.0...v1.16.0) (2026-12-19)


### Features

* **editor:** edit table cells in place with a table toolbar ([#521](https://github.com/alasin-app/alasin/issues/521)) ([bcab3fb](https://github.com/alasin-app/alasin/commit/bcab3fbc8e9c388c3a7cea0fe4af301069aa4360))
* open an archived post or page straight in its preview ([#518](https://github.com/alasin-app/alasin/issues/518)) ([91984d4](https://github.com/alasin-app/alasin/commit/91984d460817ca11d0ee151932ed09af2713ba37)), closes [#504](https://github.com/alasin-app/alasin/issues/504)
* preview an archived page or post ([#514](https://github.com/alasin-app/alasin/issues/514)) ([abb5a8e](https://github.com/alasin-app/alasin/commit/abb5a8e9b508d6c0c3f891bed49299af1ec93280))


### Bug Fixes

* remove the unused [preview] css_url option ([#517](https://github.com/alasin-app/alasin/issues/517)) ([e9c6255](https://github.com/alasin-app/alasin/commit/e9c62553f6a0b7eeac45683b060407ed7e1ed73d)), closes [#516](https://github.com/alasin-app/alasin/issues/516)

## [1.15.0](https://github.com/alasin-app/alasin/compare/v1.14.1...v1.15.0) (2026-12-19)


### Features

* **editor:** show and edit Markdown tables in rich mode ([#507](https://github.com/alasin-app/alasin/issues/507)) ([2927c69](https://github.com/alasin-app/alasin/commit/2927c69bda3b2f90ac5cd5e30cc59e893653ba3a)), closes [#440](https://github.com/alasin-app/alasin/issues/440)

## [1.14.1](https://github.com/alasin-app/alasin/compare/v1.14.0...v1.14.1) (2026-12-09)


### Bug Fixes

* **auth:** always show GitHub's account picker on login ([#492](https://github.com/alasin-app/alasin/issues/492)) ([6794785](https://github.com/alasin-app/alasin/commit/67947857fc318ed854220d2905d6a8c450a98e5a)), closes [#465](https://github.com/alasin-app/alasin/issues/465)

## [1.14.0](https://github.com/alasin-app/alasin/compare/v1.13.0...v1.14.0) (2026-12-08)


### Features

* attach PDF files to posts and pages ([#484](https://github.com/alasin-app/alasin/issues/484)) ([4347737](https://github.com/alasin-app/alasin/commit/43477379b901463bbef51623177a06facf92cbab)), closes [#464](https://github.com/alasin-app/alasin/issues/464)
* **media:** list attached files apart from photos, and bin orphaned ones ([#485](https://github.com/alasin-app/alasin/issues/485)) ([65646f1](https://github.com/alasin-app/alasin/commit/65646f162bde40e328cff304054b0c46fdf4fd2e)), closes [#464](https://github.com/alasin-app/alasin/issues/464)

## [1.13.0](https://github.com/alasin-app/alasin/compare/v1.12.3...v1.13.0) (2026-12-08)


### Features

* **drafts:** publish unsaved changes in one commit ([#478](https://github.com/alasin-app/alasin/issues/478)) ([181506b](https://github.com/alasin-app/alasin/commit/181506bc1ded73cf13e7c6b44ded5cddfde6c0ff)), closes [#477](https://github.com/alasin-app/alasin/issues/477)
* **pages:** menu entries for pages, nested by parent page ([#474](https://github.com/alasin-app/alasin/issues/474)) ([1140114](https://github.com/alasin-app/alasin/commit/11401142be150cc749167a7a067c5237bdf5b92a))
* **pages:** pages under a parent page ([#466](https://github.com/alasin-app/alasin/issues/466)) ([ba926d7](https://github.com/alasin-app/alasin/commit/ba926d7b90b94933e9caa59646b02a0ef01431dd)), closes [#463](https://github.com/alasin-app/alasin/issues/463)
* **pages:** the Pages list as a tree ([#470](https://github.com/alasin-app/alasin/issues/470)) ([0669f5f](https://github.com/alasin-app/alasin/commit/0669f5fd2c3da0cfb47324c0924c017ea707fd36)), closes [#469](https://github.com/alasin-app/alasin/issues/469)
* **skeleton:** Blowfish theme, with the main menu following the page tree ([#476](https://github.com/alasin-app/alasin/issues/476)) ([b1098a9](https://github.com/alasin-app/alasin/commit/b1098a9be277cc7c86fda755a66138291a6fee07)), closes [#472](https://github.com/alasin-app/alasin/issues/472)

## [1.12.3](https://github.com/alasin-app/alasin/compare/v1.12.2...v1.12.3) (2026-12-04)


### Bug Fixes

* **skeleton:** install Hugo through hugo-bin instead of hugo-extended ([#459](https://github.com/alasin-app/alasin/issues/459)) ([a1a2c74](https://github.com/alasin-app/alasin/commit/a1a2c741b9180b82750d05c6e1c90f85e0e851ef)), closes [#458](https://github.com/alasin-app/alasin/issues/458)

## [1.12.2](https://github.com/alasin-app/alasin/compare/v1.12.1...v1.12.2) (2026-12-04)


### Bug Fixes

* **deps:** clear the high and critical npm audit findings ([#445](https://github.com/alasin-app/alasin/issues/445)) ([091e2e7](https://github.com/alasin-app/alasin/commit/091e2e73c25d672d82d3cde7d1fe0696a98f7965)), closes [#444](https://github.com/alasin-app/alasin/issues/444)
* **deps:** update hono to 4.13.23 for its security fixes ([#449](https://github.com/alasin-app/alasin/issues/449)) ([64240a5](https://github.com/alasin-app/alasin/commit/64240a51776b0bb18573aecb7dc99c30b75bfb37)), closes [#448](https://github.com/alasin-app/alasin/issues/448)
* **site:** tar 8 in the site skeleton (Dependabot alerts) ([#451](https://github.com/alasin-app/alasin/issues/451)) ([59a9f07](https://github.com/alasin-app/alasin/commit/59a9f073d859bcac3271f520a9036290f8cbe066)), closes [#450](https://github.com/alasin-app/alasin/issues/450)

## [1.12.1](https://github.com/alasin-app/alasin/compare/v1.12.0...v1.12.1) (2026-11-26)


### Bug Fixes

* compile the configuration into the Worker, so three or more sites deploy ([#433](https://github.com/alasin-app/alasin/issues/433)) ([b0f9ae8](https://github.com/alasin-app/alasin/commit/b0f9ae8ebe10b92b70d11234ab1c66407f7b5682)), closes [#432](https://github.com/alasin-app/alasin/issues/432)

## [1.12.0](https://github.com/alasin-app/alasin/compare/v1.11.1...v1.12.0) (2026-11-01)


### Features

* **editor:** show page bundle images, not editable ([#417](https://github.com/alasin-app/alasin/issues/417)) ([6572fda](https://github.com/alasin-app/alasin/commit/6572fdac7fa7bdac0e9cfea9ed98231754463f0e)), closes [#416](https://github.com/alasin-app/alasin/issues/416)
* **web:** posts oldest first, and lists in their address to share ([#401](https://github.com/alasin-app/alasin/issues/401)) ([cbb8fda](https://github.com/alasin-app/alasin/commit/cbb8fda7de21d3a8d74954e69b8f79d738427271))

## [1.11.1](https://github.com/alasin-app/alasin/compare/v1.11.0...v1.11.1) (2026-10-22)


### Bug Fixes

* every site's photos show; sites gained after signing in appear; setup installs a new app on every site ([#388](https://github.com/alasin-app/alasin/issues/388)) ([1d08e4f](https://github.com/alasin-app/alasin/commit/1d08e4fc65c77c5cb43541ff55a00a9765b19bc3))

## [1.11.0](https://github.com/alasin-app/alasin/compare/v1.10.0...v1.11.0) (2026-10-22)


### Features

* **scripts:** setup adds sites to a deployment, documented ([#382](https://github.com/alasin-app/alasin/issues/382)) ([e6fe95c](https://github.com/alasin-app/alasin/commit/e6fe95c1a5a494f97e8f33eeea4b02e5d93cdfb9)), closes [#325](https://github.com/alasin-app/alasin/issues/325)
* **web:** the app works with a deployment's sites ([#379](https://github.com/alasin-app/alasin/issues/379)) ([ae89af2](https://github.com/alasin-app/alasin/commit/ae89af2a532ef54bd0634064c9d3d148429f3040)), closes [#325](https://github.com/alasin-app/alasin/issues/325)
* **worker:** one deployment serves several sites ([#378](https://github.com/alasin-app/alasin/issues/378)) ([c0f9a69](https://github.com/alasin-app/alasin/commit/c0f9a69b5d83b3c262ee28263020af7a7f16e0ea))


### Bug Fixes

* **ci:** the release's wiki job can push to the wiki ([#376](https://github.com/alasin-app/alasin/issues/376)) ([2639563](https://github.com/alasin-app/alasin/commit/2639563833e1ee46e88473d856427494ecc11e43)), closes [#370](https://github.com/alasin-app/alasin/issues/370)

## [1.10.0](https://github.com/alasin-app/alasin/compare/v1.9.0...v1.10.0) (2026-10-21)


### Features

* **ci:** What's New written on the release PR, published after the release ([#372](https://github.com/alasin-app/alasin/issues/372)) ([d19a711](https://github.com/alasin-app/alasin/commit/d19a71173783a4c21318a3ab568e21145466bcd7))


### Bug Fixes

* **wiki:** the What's New page is titled What's New ([#371](https://github.com/alasin-app/alasin/issues/371)) ([76a20df](https://github.com/alasin-app/alasin/commit/76a20df1d4c95031b23fd7053a6638bc8261084a)), closes [#369](https://github.com/alasin-app/alasin/issues/369)

## [1.9.0](https://github.com/alasin-app/alasin/compare/v1.8.1...v1.9.0) (2026-10-21)


### Features

* **scripts:** screenshots of What's New features, stored as in Media ([#365](https://github.com/alasin-app/alasin/issues/365)) ([f823ed8](https://github.com/alasin-app/alasin/commit/f823ed8de6a6728b1b359a6ac6b716aa83ae179e))
* **web:** a link to alasin.app next to the version in the sidebar ([#366](https://github.com/alasin-app/alasin/issues/366)) ([f2699be](https://github.com/alasin-app/alasin/commit/f2699be9ee4ba487ac7c03363460b1da01def2d2)), closes [#364](https://github.com/alasin-app/alasin/issues/364)

## [1.8.1](https://github.com/alasin-app/alasin/compare/v1.8.0...v1.8.1) (2026-10-20)


### Bug Fixes

* **ci:** releases deploy production from the release workflow ([#358](https://github.com/alasin-app/alasin/issues/358)) ([63985d4](https://github.com/alasin-app/alasin/commit/63985d46f35e88bd0a99201075016099b8853a44))

## [1.8.0](https://github.com/alasin-app/alasin/compare/v1.7.1...v1.8.0) (2026-10-20)


### Features

* **scripts:** npm run screenshots takes the app's screenshots for alasin.app ([#354](https://github.com/alasin-app/alasin/issues/354)) ([555074b](https://github.com/alasin-app/alasin/commit/555074b8e8b1546f4871ac4d5855ff94748dc05f))
* **scripts:** screenshots show the test site's photos in Media ([#355](https://github.com/alasin-app/alasin/issues/355)) ([76fdeff](https://github.com/alasin-app/alasin/commit/76fdeff1a59a2b7137bebe6d5720162efd6ef840))

## [1.7.1](https://github.com/alasin-app/alasin/compare/v1.7.0...v1.7.1) (2026-10-20)


### Bug Fixes

* **site:** adm-zip 0.6.1 in the site skeleton (Dependabot alerts) ([#349](https://github.com/alasin-app/alasin/issues/349)) ([0c58e41](https://github.com/alasin-app/alasin/commit/0c58e413f377bfd382ddaee101155b378edadbb5))

## [1.7.0](https://github.com/alasin-app/alasin/compare/v1.6.0...v1.7.0) (2026-10-20)


### Features

* **categories:** rename and move categories ([#330](https://github.com/alasin-app/alasin/issues/330)) ([a923367](https://github.com/alasin-app/alasin/commit/a92336761f3bcf8f0987c9e554ef48c3f7e1deba)), closes [#156](https://github.com/alasin-app/alasin/issues/156)
* **scripts:** create-site makes a test site on its own domains, deployed by CI ([#327](https://github.com/alasin-app/alasin/issues/327)) ([ff1699e](https://github.com/alasin-app/alasin/commit/ff1699efac839271302beb5dd0172930c608e948)), closes [#326](https://github.com/alasin-app/alasin/issues/326)


### Bug Fixes

* **categories:** posts listing a category by name count as using it; the edit sheet keeps its mode ([#335](https://github.com/alasin-app/alasin/issues/335)) ([4e0586e](https://github.com/alasin-app/alasin/commit/4e0586e3e9d0e19df0013191485e71e13be25b2b)), closes [#333](https://github.com/alasin-app/alasin/issues/333) [#334](https://github.com/alasin-app/alasin/issues/334)

## [1.6.0](https://github.com/alasin-app/alasin/compare/v1.5.0...v1.6.0) (2026-10-20)


### Features

* **scripts:** create-site --remove and --remove-dev remove a site it made ([#295](https://github.com/alasin-app/alasin/issues/295)) ([0983cab](https://github.com/alasin-app/alasin/commit/0983cabfde93cd790e6adf5d488629fe358c37d8))
* **scripts:** create-site --reset-dev puts the dev site back to its sample content ([#292](https://github.com/alasin-app/alasin/issues/292)) ([209444a](https://github.com/alasin-app/alasin/commit/209444aa45c08c491c413d3a5feac230da882b15))
* **scripts:** create-site adds the dev site's sample content ([#286](https://github.com/alasin-app/alasin/issues/286)) ([a981242](https://github.com/alasin-app/alasin/commit/a981242c357ff7f2aa3a6aa0f2a5505401f35c39))
* **scripts:** create-site creates the buckets and the site repository ([#284](https://github.com/alasin-app/alasin/issues/284)) ([88a5586](https://github.com/alasin-app/alasin/commit/88a5586ac223879f0b86c92975e37cc3e1572612))
* **scripts:** create-site creates the site Worker and connects Workers Builds ([#285](https://github.com/alasin-app/alasin/issues/285)) ([e8c4b10](https://github.com/alasin-app/alasin/commit/e8c4b10e6f2912935f9c96c4350b8dda5a4b8194))
* **scripts:** create-site plans a new site and warns about existing ones ([#269](https://github.com/alasin-app/alasin/issues/269)) ([6740f2f](https://github.com/alasin-app/alasin/commit/6740f2f01ce03edf0d775a7734695a039d343591)), closes [#253](https://github.com/alasin-app/alasin/issues/253)
* **scripts:** create-site recognises a site deployed under other names ([#279](https://github.com/alasin-app/alasin/issues/279)) ([2c82e14](https://github.com/alasin-app/alasin/commit/2c82e141e13c4008ae37128896b488f3fed140c5)), closes [#278](https://github.com/alasin-app/alasin/issues/278)
* **scripts:** create-site sets up Alasin itself ([#289](https://github.com/alasin-app/alasin/issues/289)) ([af4122e](https://github.com/alasin-app/alasin/commit/af4122e988f8138741d7574f942c3b6cf1a1a6db))
* **scripts:** deployments/ folder and --site for several sites ([#264](https://github.com/alasin-app/alasin/issues/264)) ([324059b](https://github.com/alasin-app/alasin/commit/324059b1e4def4eee253d923c9294bef87dfc70c)), closes [#263](https://github.com/alasin-app/alasin/issues/263)
* **scripts:** dev sample content for create-site ([#283](https://github.com/alasin-app/alasin/issues/283)) ([a9eb9c5](https://github.com/alasin-app/alasin/commit/a9eb9c535736e3dd399f27efe258d67978af8b66))
* **scripts:** sample stock images with credits for dev sites ([#282](https://github.com/alasin-app/alasin/issues/282)) ([fbd3205](https://github.com/alasin-app/alasin/commit/fbd32052108447c3b1e963e49f9eb4bfab68d570)), closes [#259](https://github.com/alasin-app/alasin/issues/259)
* **scripts:** skeleton Hugo site on PaperMod for create-site ([#281](https://github.com/alasin-app/alasin/issues/281)) ([4de2618](https://github.com/alasin-app/alasin/commit/4de2618654e70b3a3100e910af8e80ed382c57f0)), closes [#254](https://github.com/alasin-app/alasin/issues/254)


### Bug Fixes

* **install:** Cloudflare's GitHub app on the repository's owner, and wait for GitHub ([#312](https://github.com/alasin-app/alasin/issues/312)) ([964689d](https://github.com/alasin-app/alasin/commit/964689da98d65a365d55de7fadc8f4a95aee506f))
* **scripts:** create-site checks domains through Cloudflare, not the local resolver ([#297](https://github.com/alasin-app/alasin/issues/297)) ([9b2888b](https://github.com/alasin-app/alasin/commit/9b2888b91cce776ac1fa16be2c882ef2a954f354))
* **scripts:** create-site says what's already done on a re-run ([#288](https://github.com/alasin-app/alasin/issues/288)) ([3de6072](https://github.com/alasin-app/alasin/commit/3de6072814d226e78f1da6c6a3bc1ba4c06cb09e))
* **scripts:** escape fully where code scanning found it incomplete ([#322](https://github.com/alasin-app/alasin/issues/322)) ([8e87e93](https://github.com/alasin-app/alasin/commit/8e87e93d4121432955cd618487158c735e553fa1))
* **site:** top-level pages in the site's main menu ([#313](https://github.com/alasin-app/alasin/issues/313)) ([138f7e8](https://github.com/alasin-app/alasin/commit/138f7e80e7a96f0cc2aa9d0fc6c62d45cafb0d01))


### Documentation

* documentation as wiki pages, split for site owners and for developers ([#317](https://github.com/alasin-app/alasin/issues/317)) ([fea1e8e](https://github.com/alasin-app/alasin/commit/fea1e8eb282f69b7bc8fd6e2bddc9e860cd1c673))
* INSTALLATION.md, step by step for a new site and for an existing one ([#299](https://github.com/alasin-app/alasin/issues/299)) ([2e0d67d](https://github.com/alasin-app/alasin/commit/2e0d67d36d83f8bcdd1633553b6b19923ad49e4c))
* **install:** the Cloudflare GitHub app stop under Troubleshooting ([#315](https://github.com/alasin-app/alasin/issues/315)) ([29f1e3d](https://github.com/alasin-app/alasin/commit/29f1e3da43abcdb3f51da57eb374a356e5c06180))
* one create-site plan check for all environments ([#275](https://github.com/alasin-app/alasin/issues/275)) ([43d75f9](https://github.com/alasin-app/alasin/commit/43d75f9bddafa90ca0593663fd80c30d4e585569))
* separate create-site plan checks for dev and production ([#272](https://github.com/alasin-app/alasin/issues/272)) ([7ac76e2](https://github.com/alasin-app/alasin/commit/7ac76e2c985141a7b8234dedce3314cd64743198))
* the pull request template asks which wiki pages changed ([#319](https://github.com/alasin-app/alasin/issues/319)) ([d1c6180](https://github.com/alasin-app/alasin/commit/d1c618042c7db271e55b1f2dc94162401076f43d))

## [1.5.0](https://github.com/oh2th/alasin/compare/v1.4.1...v1.5.0) (2026-10-18)


### Features

* **users:** show newly accepted collaborators right away ([#232](https://github.com/oh2th/alasin/issues/232)) ([eca3f7a](https://github.com/oh2th/alasin/commit/eca3f7ade20eaa348508120d3d3a7ae598b937fa))


### Bug Fixes

* don't serve avatars cached at the edge under the old one-day rule ([#247](https://github.com/oh2th/alasin/issues/247)) ([ab35039](https://github.com/oh2th/alasin/commit/ab35039d35068ca1dc295997d6db955a481fad9f))
* show a new GitHub avatar within minutes instead of up to two days ([eca3f7a](https://github.com/oh2th/alasin/commit/eca3f7ade20eaa348508120d3d3a7ae598b937fa))

## [1.4.1](https://github.com/oh2th/alasin/compare/v1.4.0...v1.4.1) (2026-10-18)


### Bug Fixes

* **media:** count images used anywhere in the content folder ([#237](https://github.com/oh2th/alasin/issues/237)) ([a47d555](https://github.com/oh2th/alasin/commit/a47d555d4956d29c360574c2ebdb30b6c824a55f))

## [1.4.0](https://github.com/oh2th/alasin/compare/v1.3.0...v1.4.0) (2026-10-18)


### Features

* delete orphaned media images via the Bin ([#233](https://github.com/oh2th/alasin/issues/233)) ([4e8733b](https://github.com/oh2th/alasin/commit/4e8733b44685e15ca4c81657b952010b53a094b0)), closes [#160](https://github.com/oh2th/alasin/issues/160)

## [1.3.0](https://github.com/oh2th/alasin/compare/v1.2.0...v1.3.0) (2026-10-17)


### Features

* **test-runs:** mark failed and fixed checks from bug sub-issues ([#224](https://github.com/oh2th/alasin/issues/224)) ([941ac40](https://github.com/oh2th/alasin/commit/941ac4045f6eed92d66f1f07685bbab16cfdc688)), closes [#223](https://github.com/oh2th/alasin/issues/223)


### Bug Fixes

* **security:** edit locks on every save, and editId can't name a draft ([#215](https://github.com/oh2th/alasin/issues/215)) ([4d6d8a8](https://github.com/oh2th/alasin/commit/4d6d8a849885b1b9f9f4ba327436dcb769dd912b)), closes [#214](https://github.com/oh2th/alasin/issues/214)

## [1.2.0](https://github.com/oh2th/alasin/compare/v1.1.0...v1.2.0) (2026-10-17)


### Features

* **users:** invite and remove people on GitHub from Users ([#208](https://github.com/oh2th/alasin/issues/208)) ([e74522e](https://github.com/oh2th/alasin/commit/e74522e52a2cf4c9a8abcb9a7808def9081b54a3)), closes [#207](https://github.com/oh2th/alasin/issues/207)

## [1.1.0](https://github.com/oh2th/alasin/compare/v1.0.0...v1.1.0) (2026-10-17)


### Features

* **setup:** year folders and dated post addresses for new sites ([#201](https://github.com/oh2th/alasin/issues/201)) ([bbbbf51](https://github.com/oh2th/alasin/commit/bbbbf51399b2cdf37b261c3c0527b98a263c7b83)), closes [#199](https://github.com/oh2th/alasin/issues/199)


### Bug Fixes

* **home:** keep other people's saved drafts out of Only on this device ([#200](https://github.com/oh2th/alasin/issues/200)) ([c698633](https://github.com/oh2th/alasin/commit/c69863354525bff4dc986eaafe54ac3cfc59e11e)), closes [#198](https://github.com/oh2th/alasin/issues/198)

## [1.0.0](https://github.com/oh2th/alasin/compare/v1.0.0-pre.6...v1.0.0) (2026-10-17)


### ⚠ BREAKING CHANGES

* **authors:** a site that left author_field unset now gets author and author_id in new and saved posts, and Home's My drafts and My recent posts show only the signed-in user's posts instead of everyone's. Run npm run setup (it turns author_field on and reports it), and set author_field/author_id_field if the site's theme uses other field names.

### Features

* **authors:** author settings always on ([#185](https://github.com/oh2th/alasin/issues/185)) ([839d44c](https://github.com/oh2th/alasin/commit/839d44c7167a0647aec800abcdaea31fde9bd710)), closes [#169](https://github.com/oh2th/alasin/issues/169) [#166](https://github.com/oh2th/alasin/issues/166)


### Miscellaneous

* release 1.0.0 ([#186](https://github.com/oh2th/alasin/issues/186)) ([69dd1ae](https://github.com/oh2th/alasin/commit/69dd1ae21b4c874f5a90545f1702e1a8cdb6c8d1))

## [1.0.0-pre.6](https://github.com/oh2th/alasin/compare/v1.0.0-pre.5...v1.0.0-pre.6) (2026-10-17)


### ⚠ BREAKING CHANGES

* **drafts:** a site that marks posts as drafts with draft: true in its content folders no longer sees them as drafts in Alasin. Move them into the drafts folder (or remove the key) before updating.

### Features

* **drafts:** remove the draft key ([#181](https://github.com/oh2th/alasin/issues/181)) ([9af4509](https://github.com/oh2th/alasin/commit/9af45097dee3db97c7d233204573a4c14b9a7729)), closes [#180](https://github.com/oh2th/alasin/issues/180)

## [1.0.0-pre.5](https://github.com/oh2th/alasin/compare/v1.0.0-pre.4...v1.0.0-pre.5) (2026-10-17)


### Features

* **authors:** identify authors by GitHub login in author_id ([#176](https://github.com/oh2th/alasin/issues/176)) ([92ef6c1](https://github.com/oh2th/alasin/commit/92ef6c111f29eeb3d0b4417298da8bd6de2d8ede)), closes [#167](https://github.com/oh2th/alasin/issues/167) [#165](https://github.com/oh2th/alasin/issues/165)

## [1.0.0-pre.4](https://github.com/oh2th/alasin/compare/v1.0.0-pre.3...v1.0.0-pre.4) (2026-10-17)


### Features

* **editor:** choose the author in the details ([#150](https://github.com/oh2th/alasin/issues/150)) ([b047f07](https://github.com/oh2th/alasin/commit/b047f076751235e6e6b61a98475e08eeaaebee90))
* **editor:** edit details in a sheet, compact summary in the page ([#146](https://github.com/oh2th/alasin/issues/146)) ([38d7b96](https://github.com/oh2th/alasin/commit/38d7b96908172597c51ad97ab8aa35e405cac645))


### Bug Fixes

* **lists:** read the list again when the site settings change ([#162](https://github.com/oh2th/alasin/issues/162)) ([5555425](https://github.com/oh2th/alasin/commit/55554259cdedae3f6bd191909337fa3be5b8b1e1))
* **setup:** write configuration files in plain ASCII ([#170](https://github.com/oh2th/alasin/issues/170)) ([949c1b8](https://github.com/oh2th/alasin/commit/949c1b830a6a4c7746db521ccc3cff37bb37f18b))

## [1.0.0-pre.3](https://github.com/oh2th/alasin/compare/v1.0.0-pre.2...v1.0.0-pre.3) (2026-10-17)


### Features

* **editor:** add photos to galleries and edit picture texts ([d179c30](https://github.com/oh2th/alasin/commit/d179c30132b25775ae371cf2ef41bfd53180c4cf))

## [1.0.0-pre.2](https://github.com/oh2th/alasin/compare/v1.0.0-pre1...v1.0.0-pre.2) (2026-10-16)


### CI

* release pre-releases as 1.0.0-pre.N ([#137](https://github.com/oh2th/alasin/issues/137)) ([4cc1e13](https://github.com/oh2th/alasin/commit/4cc1e13b2c0e680d97cce515be159a2cf0e12975))

## [1.0.0-pre1](https://github.com/oh2th/alasin/compare/v0.12.0...v1.0.0-pre1) (2026-10-16)


### Features

* manage categories ([#116](https://github.com/oh2th/alasin/issues/116)) ([d8cb411](https://github.com/oh2th/alasin/commit/d8cb411fead8871d06e01d24bc56e8f6dfd566b9))
* media library filter: All, Used, Orphaned ([#128](https://github.com/oh2th/alasin/issues/128)) ([a186495](https://github.com/oh2th/alasin/commit/a186495f644fe226fc0529b29fae4c23363df73d))
* media library, and reusing its photos in posts ([#124](https://github.com/oh2th/alasin/issues/124)) ([ea33cb9](https://github.com/oh2th/alasin/commit/ea33cb98bed10fbe341d1394f617cad10eb56af3))
* My posts on the home screen ([#119](https://github.com/oh2th/alasin/issues/119)) ([5744c6f](https://github.com/oh2th/alasin/commit/5744c6f5c49a73c76e0e1f4606ff0f436e0c3a4e))
* photo counts for every month in the media library ([#129](https://github.com/oh2th/alasin/issues/129)) ([bc8365d](https://github.com/oh2th/alasin/commit/bc8365d2da10324db803d955d4b95b01727ef3f7))
* year headings in the media library ([#125](https://github.com/oh2th/alasin/issues/125)) ([05d484e](https://github.com/oh2th/alasin/commit/05d484e4f156921a5e736dfffa12ddaf4adefedc))


### Bug Fixes

* fast typing no longer pushes characters past the cursor ([#122](https://github.com/oh2th/alasin/issues/122)) ([ad8bfd7](https://github.com/oh2th/alasin/commit/ad8bfd7953c4831f4ecfcb5cf99a6f08ef5c6a19))
* Home says My recent posts ([#127](https://github.com/oh2th/alasin/issues/127)) ([eca28b9](https://github.com/oh2th/alasin/commit/eca28b91504c84ec7024a3517992d7dc274376a8))
* Media's used and orphaned counts follow saved changes ([#131](https://github.com/oh2th/alasin/issues/131)) ([f2a99bf](https://github.com/oh2th/alasin/commit/f2a99bfd94e29206fef66a3174376757f3372450))
* no empty band above the title on wide screens ([#120](https://github.com/oh2th/alasin/issues/120)) ([43143f9](https://github.com/oh2th/alasin/commit/43143f97a4526e6677ea29da3eebea10c0e8c46c))
* setup doesn't repeat where access is managed ([#117](https://github.com/oh2th/alasin/issues/117)) ([00bbd8c](https://github.com/oh2th/alasin/commit/00bbd8c8cf67f3ecd571ab27bca4f94799eecf33))


### Documentation

* record manual check 5.13 ([#133](https://github.com/oh2th/alasin/issues/133)) ([42d1ec4](https://github.com/oh2th/alasin/commit/42d1ec4c4098d75f5331b2cc572c67c1626d5353))

## [0.12.0](https://github.com/oh2th/alasin/compare/v0.11.0...v0.12.0) (2026-10-16)


### ⚠ BREAKING CHANGES

* alasin.toml no longer accepts [users]. Run npm run setup to remove it automatically, or delete the [users] tables by hand. Everyone with write access to the site repository can log in.
* [users] allow no longer accepts author. Run npm run setup to update alasin.toml automatically, or delete the author entries by hand.

### Features

* access from the site repository's collaborators ([#108](https://github.com/oh2th/alasin/issues/108)) ([128bc28](https://github.com/oh2th/alasin/commit/128bc283124c3d49f9672c2ac9d24a205ef3873c))
* archive and Bin folders in the configuration ([#77](https://github.com/oh2th/alasin/issues/77)) ([fd6057a](https://github.com/oh2th/alasin/commit/fd6057adb123320ed13e4b86c7f14f813374b687))
* author and tag filters, tag suggestions ([#93](https://github.com/oh2th/alasin/issues/93)) ([5816223](https://github.com/oh2th/alasin/commit/5816223e4ca9c215299d11b61690b4752e9664d3))
* authors by full name ([#87](https://github.com/oh2th/alasin/issues/87)) ([3c617c7](https://github.com/oh2th/alasin/commit/3c617c7bd653af5a71413d99211bc55ad02446d1))
* delete to the Bin, recover, delete permanently, Empty Bin ([#106](https://github.com/oh2th/alasin/issues/106)) ([eb2e6d1](https://github.com/oh2th/alasin/commit/eb2e6d167256fc798ff54145860f9fb7b7acb013))
* edit published posts and pages ([#90](https://github.com/oh2th/alasin/issues/90)) ([de71697](https://github.com/oh2th/alasin/commit/de7169739a9908a229a7f922c8d107b08cfa7883))
* faster lists, several categories in the filter, all drafts ([#85](https://github.com/oh2th/alasin/issues/85)) ([69a6a4a](https://github.com/oh2th/alasin/commit/69a6a4a9d03b2aa0bed9249ce3e44f827718f923))
* filters on one line, build ID in the sidebar ([#95](https://github.com/oh2th/alasin/issues/95)) ([b873943](https://github.com/oh2th/alasin/commit/b873943013e7b53108483bafd428ee91deffb178))
* full names from GitHub profiles for every allowed user ([#88](https://github.com/oh2th/alasin/issues/88)) ([85d1eaa](https://github.com/oh2th/alasin/commit/85d1eaa95eec870eb8e7e190cfa52aa83dc22eff))
* My drafts on the home screen ([#91](https://github.com/oh2th/alasin/issues/91)) ([aa4507e](https://github.com/oh2th/alasin/commit/aa4507e5f5bf89177ed8e58d03985ad5d2f9f4fa))
* nested categories, shown as a tree ([#80](https://github.com/oh2th/alasin/issues/80)) ([347c137](https://github.com/oh2th/alasin/commit/347c137d3e5671b267b0c4bdf2060c630a55f51f))
* nightly cleanup of the drafts bucket; Discard for never-saved drafts ([#107](https://github.com/oh2th/alasin/issues/107)) ([46e7964](https://github.com/oh2th/alasin/commit/46e7964af15e929f57cd2fc597dff3653eaa0837))
* no [users] section; access only from the site repository ([#110](https://github.com/oh2th/alasin/issues/110)) ([9641879](https://github.com/oh2th/alasin/commit/96418791cd64a9424a66abd057ce8385ec8be29f))
* no author option for users ([#89](https://github.com/oh2th/alasin/issues/89)) ([0b0dafd](https://github.com/oh2th/alasin/commit/0b0dafd13d36a4e9396bdcae385a3cedcf03c624))
* one editor at a time ([#97](https://github.com/oh2th/alasin/issues/97)) ([e167450](https://github.com/oh2th/alasin/commit/e167450f9980fd774390106065a78147507de701))
* Posts and Pages lists with search and filters ([#84](https://github.com/oh2th/alasin/issues/84)) ([6973c4b](https://github.com/oh2th/alasin/commit/6973c4bc3376b573e0c268ff6960859a4fc20c69))
* publish drafts with their photos ([#78](https://github.com/oh2th/alasin/issues/78)) ([96e80dc](https://github.com/oh2th/alasin/commit/96e80dc70fa3f2debed951f3d8a2e4a4940806e4))
* read the site's posts and pages for lists and search ([#83](https://github.com/oh2th/alasin/issues/83)) ([611a516](https://github.com/oh2th/alasin/commit/611a5160246096d9d7898e5bf3a526a674ecab4c))
* round-trip check for existing posts ([#82](https://github.com/oh2th/alasin/issues/82)) ([472174d](https://github.com/oh2th/alasin/commit/472174d071149806de344411362d494007565c74))
* setup adds new configuration sections to alasin.toml ([#79](https://github.com/oh2th/alasin/issues/79)) ([cf85420](https://github.com/oh2th/alasin/commit/cf85420f263d07d26a0400ca4efa85a4ba097b19))
* setup adds new options to existing sections of alasin.toml ([#111](https://github.com/oh2th/alasin/issues/111)) ([80677e0](https://github.com/oh2th/alasin/commit/80677e060ea5ff5a30eff463964a4734b35f4360))
* show authors and who last changed each post ([#86](https://github.com/oh2th/alasin/issues/86)) ([bb5ede9](https://github.com/oh2th/alasin/commit/bb5ede90a76bbe3910852a3ff8af195c734a6f16))
* tell when a new version of the app is deployed ([#94](https://github.com/oh2th/alasin/issues/94)) ([f848de6](https://github.com/oh2th/alasin/commit/f848de63dc4e8e4abdd03b58e92a8ccd26a5c737))
* unpublish, archive and republish ([#101](https://github.com/oh2th/alasin/issues/101)) ([2c84a68](https://github.com/oh2th/alasin/commit/2c84a683cfeaf070c99b30a57c5b7d59c1670f3c))
* Users section and README on users and access ([#104](https://github.com/oh2th/alasin/issues/104)) ([c5d7750](https://github.com/oh2th/alasin/commit/c5d775080cd39b7621e80a18704c6b9e2833f241))


### Bug Fixes

* create the GitHub App as public so every listed user can sign in ([#99](https://github.com/oh2th/alasin/issues/99)) ([6eb05c9](https://github.com/oh2th/alasin/commit/6eb05c9296d5f0e54f684108137117189bc6fe51))
* exact category filter, rename on new address, warn about a taken address ([#92](https://github.com/oh2th/alasin/issues/92)) ([2a80ee5](https://github.com/oh2th/alasin/commit/2a80ee52f137020028f8d6eb23b03926168f9f87))
* lists show who is editing within seconds ([#103](https://github.com/oh2th/alasin/issues/103)) ([cb0765a](https://github.com/oh2th/alasin/commit/cb0765a83a114b4778e12301388e27279356592d))
* notice a freed or taken-over edit lock within seconds ([#102](https://github.com/oh2th/alasin/issues/102)) ([346b03f](https://github.com/oh2th/alasin/commit/346b03fac0efe2b844ed4c1cfb216db6a8c14b3f))
* setup doesn't ask about a user list ([#109](https://github.com/oh2th/alasin/issues/109)) ([86e2e28](https://github.com/oh2th/alasin/commit/86e2e28f5586b32a46e2d343fe9a3695328bd6bc))

## [0.11.0](https://github.com/oh2th/alasin/compare/v0.10.3...v0.11.0) (2026-10-15)


### ⚠ BREAKING CHANGES

* [site] timezone is removed. Run npm run setup to update alasin.toml automatically, or delete the timezone line by hand.

### Features

* add photos to drafts, resized in the browser ([#51](https://github.com/oh2th/alasin/issues/51)) ([e5801f6](https://github.com/oh2th/alasin/commit/e5801f6aebf6a5632ceb7e8d901d070ede6da6ba))
* add YouTube videos from the toolbar ([#69](https://github.com/oh2th/alasin/issues/69)) ([6b5ab85](https://github.com/oh2th/alasin/commit/6b5ab85f11a7a491afba849abd02958cae6e3aed))
* choose heading levels 2–5 from the toolbar ([#58](https://github.com/oh2th/alasin/issues/58)) ([ec56261](https://github.com/oh2th/alasin/commit/ec562615e66b1d678e28d5cb49af6ec10c44df13))
* continue lists and quotes on Enter, and pick the cover from the draft's photos ([#49](https://github.com/oh2th/alasin/issues/49)) ([244e7f7](https://github.com/oh2th/alasin/commit/244e7f79bd72b642fb0d3854c182fa5e2cf40c6b))
* create and edit drafts in the app ([#48](https://github.com/oh2th/alasin/issues/48)) ([b305670](https://github.com/oh2th/alasin/commit/b30567092600e20c9708659c91ab111b9e2d0f20))
* Enter in a quote continues it line by line ([#59](https://github.com/oh2th/alasin/issues/59)) ([3dd3d48](https://github.com/oh2th/alasin/commit/3dd3d485218bce1b09cd569456c758800955c812))
* Enter in a quote starts a new paragraph inside the quote ([#54](https://github.com/oh2th/alasin/issues/54)) ([5943d60](https://github.com/oh2th/alasin/commit/5943d6027c3891d7e7f9e721a129e3aa5b8f4286))
* hide the sidebar to icons only ([#71](https://github.com/oh2th/alasin/issues/71)) ([366c7ad](https://github.com/oh2th/alasin/commit/366c7ad0ee9b7a36c6f7249582d32c038a1e5fff))
* keep the environment badge in the hidden sidebar ([#73](https://github.com/oh2th/alasin/issues/73)) ([87d3000](https://github.com/oh2th/alasin/commit/87d3000b3bf21abb5171ae48c8e2c61979c57eaf))
* line breaks and quotes without Shift+Enter ([#60](https://github.com/oh2th/alasin/issues/60)) ([4023e08](https://github.com/oh2th/alasin/commit/4023e08595b85fbe418509c0c9d92c179c60d311))
* live-formatting editor on the Markdown, with a switch to raw Markdown ([#56](https://github.com/oh2th/alasin/issues/56)) ([a73db98](https://github.com/oh2th/alasin/commit/a73db98f1d47dc1061fb3a293ed07a5c582c6741))
* Markdown switch as a toolbar button ([#63](https://github.com/oh2th/alasin/issues/63)) ([226772d](https://github.com/oh2th/alasin/commit/226772d3281e994c7d910f4ff0b76d93b76cff85))
* pasting a YouTube link on its own line adds the video ([#70](https://github.com/oh2th/alasin/issues/70)) ([2194e7f](https://github.com/oh2th/alasin/commit/2194e7f7c578b80f99bd1f77fd0b27e65a34fd69))
* remind the operator to rotate secrets ([#47](https://github.com/oh2th/alasin/issues/47)) ([6a4b8ce](https://github.com/oh2th/alasin/commit/6a4b8ce645790670c2f88fa75a30b6dd27e220a2))
* save drafts to the site repository ([#44](https://github.com/oh2th/alasin/issues/44)) ([5de6359](https://github.com/oh2th/alasin/commit/5de6359ba84a254db24ad55ca4fb034b8a81eb8c))
* sidebar hide/show button at the bottom of the sidebar ([#72](https://github.com/oh2th/alasin/issues/72)) ([1fdea2d](https://github.com/oh2th/alasin/commit/1fdea2df42edc8d67c7aa7d40c8b0f46514f11bf))
* store draft images in the private drafts bucket ([#45](https://github.com/oh2th/alasin/issues/45)) ([f4d35da](https://github.com/oh2th/alasin/commit/f4d35da7e0ebf9bf8104c1d50a29ee3600b6702e))
* store post dates in UTC and show them in the browser's time zone ([#50](https://github.com/oh2th/alasin/issues/50)) ([b015a17](https://github.com/oh2th/alasin/commit/b015a171348240bb3792cc17d6b397b2f5d6df03))
* tidy up empty list items and quote lines when saving a draft ([#53](https://github.com/oh2th/alasin/issues/53)) ([ddd4d55](https://github.com/oh2th/alasin/commit/ddd4d55e40f2e7d564a97a7936e0c7beef90a175))


### Bug Fixes

* end lists and quotes on Enter with iOS keyboards ([#52](https://github.com/oh2th/alasin/issues/52)) ([8cb9a6e](https://github.com/oh2th/alasin/commit/8cb9a6ecd8e83f9f6629efb1d1499d2a2e6b0a65))
* keep the editor toolbar in view with the on-screen keyboard ([#68](https://github.com/oh2th/alasin/issues/68)) ([bf325ea](https://github.com/oh2th/alasin/commit/bf325ea35a78f6306c4cad45b255e5121e55c1f3))
* no blank page after a new deployment ([#55](https://github.com/oh2th/alasin/issues/55)) ([972540a](https://github.com/oh2th/alasin/commit/972540a23fb1a166a3ce3840372b8d9b9750f77e))
* right-align the date in the details form on iOS and iPadOS ([#62](https://github.com/oh2th/alasin/issues/62)) ([5b3fb1f](https://github.com/oh2th/alasin/commit/5b3fb1f7acba6ad468455a1661a04a3c77978137))
* show a Logging out screen right after confirming logout ([#46](https://github.com/oh2th/alasin/issues/46)) ([987dbbe](https://github.com/oh2th/alasin/commit/987dbbee07de8a10c49fdd113c1e2419b560003e))
* show horizontal rules as a line in the editor ([#57](https://github.com/oh2th/alasin/issues/57)) ([7fa06e6](https://github.com/oh2th/alasin/commit/7fa06e64295ca5988b83450c1e792127dd0c7fbd))

## [0.10.3](https://github.com/oh2th/alasin/compare/v0.10.2...v0.10.3) (2026-10-15)


### Bug Fixes

* don't repeat the badge and avatar above the content on wide screens ([#34](https://github.com/oh2th/alasin/issues/34)) ([daa9334](https://github.com/oh2th/alasin/commit/daa933468b9127e7b07d5c332ae060112be021e8))
* setup no longer reads secrets from .dev.vars ([#35](https://github.com/oh2th/alasin/issues/35)) ([11764b4](https://github.com/oh2th/alasin/commit/11764b4f4dc4ae37f1607fbf61289fca641648ae))
* setup reuses GitHub App credentials from .dev.vars for an environment ([#29](https://github.com/oh2th/alasin/issues/29)) ([18e211b](https://github.com/oh2th/alasin/commit/18e211b5563b7b0eee4cfc3a8c53cf7f5ae29968))
* suggest the media bucket's name for the drafts bucket ([#32](https://github.com/oh2th/alasin/issues/32)) ([bfc6ac4](https://github.com/oh2th/alasin/commit/bfc6ac40d01008c119896cc3073d7c22fb78309e))
* turn off the workers.dev address when the app has a custom domain ([#38](https://github.com/oh2th/alasin/issues/38)) ([d79da86](https://github.com/oh2th/alasin/commit/d79da868fcbfda2f058d97079aa9d483c75649f5))
* turn off Workers preview URLs on deploy ([#33](https://github.com/oh2th/alasin/issues/33)) ([d6a4192](https://github.com/oh2th/alasin/commit/d6a41922e63f3ae1a00d0bd5be0ff7888d72b789))

## [0.10.2](https://github.com/oh2th/alasin/compare/v0.10.1...v0.10.2) (2026-10-15)


### Bug Fixes

* setup confirms the Worker name, branch and badge of a deployment ([#25](https://github.com/oh2th/alasin/issues/25)) ([0af16a7](https://github.com/oh2th/alasin/commit/0af16a7843c182fbe6a2d776e3c6ec4c68db2af7))
* stop when npm swallows the options of setup, build, dev or deploy ([#24](https://github.com/oh2th/alasin/issues/24)) ([47a2b8b](https://github.com/oh2th/alasin/commit/47a2b8bb60f2a1c5370b30e9017d2c4eb273e993))

## [0.10.1](https://github.com/oh2th/alasin/compare/v0.10.0...v0.10.1) (2026-10-15)


### Bug Fixes

* setup updates alasin.toml files from older versions ([#20](https://github.com/oh2th/alasin/issues/20)) ([b5eb6c8](https://github.com/oh2th/alasin/commit/b5eb6c8dfa6440fdcf479945ce9992024e15d23c))

## [0.10.0](https://github.com/oh2th/alasin/compare/v0.9.0...v0.10.0) (2026-10-15)


### ⚠ BREAKING CHANGES

* [drafts] storage is removed and [drafts] repo_dir is renamed to [drafts] dir. Upgrade: delete the storage line from alasin.toml and rename repo_dir to dir (or remove it to use the default "drafts").

### Features

* always keep drafts in the site repository ([#14](https://github.com/oh2th/alasin/issues/14)) ([eb61506](https://github.com/oh2th/alasin/commit/eb615069964a0fd57dd896ae5e8ae66411bc2c7b))


### Bug Fixes

* accept bare hostnames in setup's URL questions ([#16](https://github.com/oh2th/alasin/issues/16)) ([2bccdc0](https://github.com/oh2th/alasin/commit/2bccdc0b1c22705c3b660f485ea49771825cba6e))

## 0.9.0 (2026-10-15)


### ⚠ BREAKING CHANGES

* the value "private" of [drafts] storage is renamed to "r2".

### Features

* choose between R2 and a repository directory for draft text ([57b8651](https://github.com/oh2th/alasin/commit/57b86511c3f70e46ad627362efc25247ee9e2252))
* iOS-style app shell with login and account sheet ([f6976d7](https://github.com/oh2th/alasin/commit/f6976d7e9c1d60335db87ea681123581210efe02))
* keep the original file name as the image base name ([06dea24](https://github.com/oh2th/alasin/commit/06dea24d700ec94d29dcd6464a96293a2f3674d2))
* setup, build, dev and deploy commands ([fa75009](https://github.com/oh2th/alasin/commit/fa75009fb980eedab66ce51cfd8636d3252f8d32))
* validated alasin.toml configuration schema ([9825db1](https://github.com/oh2th/alasin/commit/9825db1fece49c7c306f5a9e34d61d014c891fcd))
* worker with GitHub login, sessions and security headers ([7a57e8a](https://github.com/oh2th/alasin/commit/7a57e8ab54d3ccada74de61dc9ed6611e6c6e478))
