import Glide from "../../libs/glide/glide.esm.js";

/**
 * Embla carousel handler
 *
 * @param target string selector the carousel selector
 *
 * @return void
 */
function idtEmblaCarouselInit(target = '') {
    if (target && target !== '') {
        let carousels = document.querySelectorAll(target);

        if (!carousels.length) return;

        for (let carousel of carousels) {
            const carouselSettings = carousel.dataset.emblaSettings;
            const viewportNode = carousel.querySelector('.embla__viewport');
            const prevBtn = carousel.querySelector('.embla__button--prev');
            const nextBtn = carousel.querySelector('.embla__button--next');
            const dotsNode = carousel.querySelector('.embla__dots');
            let carouselPlugins = [];
            let options = {};

            if (carouselSettings) {
                try {
                    options = JSON.parse(carouselSettings);

                    // Embla's autoplay/autoScroll plugins treat numeric options
                    // (delay, startDelay, speed) as a function when the value isn't
                    // a number, so a blank value coming from an ACF field throws
                    // "t is not a function" as soon as the carousel has more than
                    // one scroll snap. Coerce them to numbers (or drop them so the
                    // plugin falls back to its own numeric defaults).
                    const toNumber = (value) => {
                        if (value === '' || value === null || typeof value === 'undefined') return undefined;
                        const parsed = Number(value);
                        return Number.isNaN(parsed) ? undefined : parsed;
                    };

                    const sanitizeNumericOptions = (config, keys) => {
                        if (!config || typeof config !== 'object') return;
                        keys.forEach((key) => {
                            if (!config.hasOwnProperty(key)) return;
                            const parsed = toNumber(config[key]);
                            if (typeof parsed === 'undefined') {
                                delete config[key];
                            } else {
                                config[key] = parsed;
                            }
                        });
                    };

                    sanitizeNumericOptions(options.autoplay, ['delay', 'startDelay']);
                    sanitizeNumericOptions(options.autoScroll, ['startDelay', 'speed']);

                    if (options.hasOwnProperty('behavior')) {
                        switch (options.behavior) {
                            case 'autoScroll':
                                if (options.hasOwnProperty('autoScroll')) {
                                    carouselPlugins.push(EmblaCarouselAutoScroll(options.autoScroll));
                                }
                                break;
                            case 'autoplay':
                            default:
                                if (options.hasOwnProperty('autoplay')) {
                                    carouselPlugins.push(EmblaCarouselAutoplay(options.autoplay));

                                    if (options.autoplay.hasOwnProperty('fade') && options.autoplay.fade) {
                                        carouselPlugins.push(EmblaCarouselFade());
                                    }
                                }
                                break;
                        }
                    }

                    if (options.hasOwnProperty('autoHeight') && options.autoHeight) {
                        carouselPlugins.push(EmblaCarouselAutoHeight());
                    }
                } catch(e) {
                    options = {};
                }
            }

            const emblaApi = EmblaCarousel(viewportNode, options, carouselPlugins);

            if (prevBtn && nextBtn) {
                const removePrevNextBtnsClickHandlers = idtEmblaCarouselAddPrevNextBtnsClickHandlers(
                    emblaApi,
                    prevBtn,
                    nextBtn,
                    options.behavior
                );

                emblaApi.on('destroy', removePrevNextBtnsClickHandlers);
            }

            if (dotsNode) {
                const removeDotBtnsAndClickHandlers = idtEmblaCarouselAddDotBtnsAndClickHandlers(
                    emblaApi,
                    dotsNode,
                    options.behavior
                );
                emblaApi.on('destroy', removeDotBtnsAndClickHandlers);

                const dotProgressEnabled = options.dotProgress === true || options.dotProgress === 'true';

                if (options.behavior === 'autoplay' && dotProgressEnabled) {
                    const removeDotProgressHandlers = idtEmblaCarouselInitDotProgress(
                        emblaApi,
                        dotsNode,
                        { autoplay: options.autoplay ? { ...options.autoplay } : {} }
                    );
                    emblaApi.on('destroy', removeDotProgressHandlers);
                }
            }
        }
    }
}

function idtEmblaCarouselAddTogglePrevNextBtnsActive(emblaApi, prevBtn, nextBtn) {
    const togglePrevNextBtnsState = () => {
        if (emblaApi.canScrollPrev()) {
            prevBtn.removeAttribute('disabled');
        } else {
            prevBtn.setAttribute('disabled', 'disabled');
        }

        if (emblaApi.canScrollNext()) {
            nextBtn.removeAttribute('disabled');
        } else {
            nextBtn.setAttribute('disabled', 'disabled');
        }
    }

    emblaApi
        .on('select', togglePrevNextBtnsState)
        .on('init', togglePrevNextBtnsState)
        .on('reInit', togglePrevNextBtnsState);

    return () => {
        prevBtn.removeAttribute('disabled');
        nextBtn.removeAttribute('disabled');
    }
}

function idtEmblaCarouselAddPrevNextBtnsClickHandlers(emblaApi, prevBtn, nextBtn, behavior) {
    let playOrStop = null;

    if (behavior === 'autoplay') {
        const autoplay = emblaApi?.plugins()?.autoplay;
        playOrStop = autoplay.isPlaying() ? autoplay.stop : autoplay.play;
    }
    if (behavior === 'autoScroll') {
        const autoScroll = emblaApi?.plugins()?.autoScroll;
        playOrStop = autoScroll.isPlaying() ? autoScroll.stop : autoScroll.play;
    }

    const scrollPrev = () => {
        emblaApi.scrollPrev();

        if (playOrStop) {
            playOrStop();
        }
    }
    const scrollNext = () => {
        emblaApi.scrollNext();

        if (playOrStop) {
            playOrStop();
        }
    }

    prevBtn.addEventListener('click', scrollPrev, false);
    nextBtn.addEventListener('click', scrollNext, false);

    const removeTogglePrevNextBtnsActive = idtEmblaCarouselAddTogglePrevNextBtnsActive(
        emblaApi,
        prevBtn,
        nextBtn
    );

    return () => {
        removeTogglePrevNextBtnsActive();
        prevBtn.removeEventListener('click', scrollPrev, false);
        nextBtn.removeEventListener('click', scrollNext, false);
    }
}

function idtEmblaCarouselAddDotBtnsAndClickHandlers(emblaApi, dotsNode, behavior) {
    let dotNodes = []
    let playOrStop = null;

    if (behavior === 'autoplay') {
        const autoplay = emblaApi?.plugins()?.autoplay;
        playOrStop = autoplay.isPlaying() ? autoplay.stop : autoplay.play;
    }
    if (behavior === 'autoScroll') {
        const autoScroll = emblaApi?.plugins()?.autoScroll;
        playOrStop = autoScroll.isPlaying() ? autoScroll.stop : autoScroll.play;
    }

    const addDotBtnsWithClickHandlers = () => {
        dotsNode.innerHTML = emblaApi
            .scrollSnapList()
            .map(() => '<button class="embla__dot" type="button"></button>')
            .join('');

        const scrollTo = (index) => {
            emblaApi.scrollTo(index);
            playOrStop();
        }

        dotNodes = Array.from(dotsNode.querySelectorAll('.embla__dot'));
        dotNodes.forEach((dotNode, index) => {
            dotNode.addEventListener('click', () => scrollTo(index), false);
        });
    }

    const toggleDotBtnsActive = () => {
        const previous = emblaApi.previousScrollSnap();
        const selected = emblaApi.selectedScrollSnap();
        dotNodes[previous].classList.remove('embla__dot--selected');
        dotNodes[selected].classList.add('embla__dot--selected');
    }

    emblaApi
        .on('init', addDotBtnsWithClickHandlers)
        .on('reInit', addDotBtnsWithClickHandlers)
        .on('init', toggleDotBtnsActive)
        .on('reInit', toggleDotBtnsActive)
        .on('select', toggleDotBtnsActive);

    return () => {
        dotsNode.innerHTML = ''
    }
}

/**
 * Animates a fill/progress bar on the currently selected dot, synced to the
 * autoplay delay. The active dot gets `.is-progress-active` and the
 * `--idt-dot-progress-duration` CSS variable; the rest of the look is done in CSS.
 *
 * @param emblaApi the Embla instance
 * @param dotsNode the dots container node
 * @param options  { autoplay: { delay } } used to read the progress duration
 * @return function a cleanup handler
 */
function idtEmblaCarouselInitDotProgress(emblaApi, dotsNode, options = {}) {
    if (!emblaApi || !dotsNode) {
        return function () {};
    }

    const autoplay = emblaApi?.plugins()?.autoplay;
    if (!autoplay) {
        return function () {};
    }

    let animationFrame = null;
    let timeoutId = null;

    const getDelay = () => {
        if (options?.autoplay?.delay) {
            const parsed = Number(options.autoplay.delay);

            if (!Number.isNaN(parsed) && parsed > 0) {
                return parsed;
            }
        }

        return 3000;
    };

    const getDotNodes = () => dotsNode.querySelectorAll('.embla__dot');

    const clearProgress = () => {
        getDotNodes().forEach((dot) => {
            dot.classList.remove('is-progress-active');
            dot.style.removeProperty('--idt-dot-progress-duration');
        });
    };

    const activateCurrentDotProgress = () => {
        clearProgress();

        const selectedIndex = emblaApi.selectedScrollSnap();
        const dotNodes = getDotNodes();
        const activeDot = dotNodes[selectedIndex];

        if (!activeDot) return;

        activeDot.style.setProperty('--idt-dot-progress-duration', `${getDelay()}ms`);

        // Force a reflow so the CSS animation restarts from 0 on every slide.
        void activeDot.offsetWidth;

        activeDot.classList.add('is-progress-active');
    };

    const restartProgress = () => {
        cancelAnimationFrame(animationFrame);
        clearTimeout(timeoutId);

        animationFrame = requestAnimationFrame(() => {
            activateCurrentDotProgress();
        });
    };

    const onPointerDown = () => {
        clearProgress();
    };

    const onSelect = () => {
        restartProgress();
    };

    const onReInit = () => {
        timeoutId = setTimeout(() => {
            restartProgress();
        }, 0);
    };

    emblaApi.on('init', onReInit);
    emblaApi.on('reInit', onReInit);
    emblaApi.on('select', onSelect);
    emblaApi.on('pointerDown', onPointerDown);

    restartProgress();

    return () => {
        cancelAnimationFrame(animationFrame);
        clearTimeout(timeoutId);
        clearProgress();
    };
}

/**
 * Bootstrap carousel external controls handler
 * @param target string selector the carousels selector
 * @return void
 */
function idtBootstrapCarouselExternalControls(target = '') {
    if(typeof bootstrap.Carousel !== 'undefined') {
        if(target && target !== '') {
            const controls = document.querySelectorAll(target);

            if(!controls.length) return;

            for(let control of controls) {
                const controlTarget = control.dataset.target;

                if(controlTarget && controlTarget !== '') {
                    const bsCarousel = new bootstrap.Carousel(controlTarget);

                    if(bsCarousel) {
                        const leftControl = control.querySelector('.idt-custom-control-left');
                        const rightControl = control.querySelector('.idt-custom-control-right');

                        leftControl.addEventListener('click', (event) => {
                            event.preventDefault();
                            bsCarousel.prev();
                        });

                        rightControl.addEventListener('click', (event) => {
                            event.preventDefault();
                            bsCarousel.next();
                        });
                    }
                }
            }
        }
    }
}

/**
 * Slick carousel external controls handler
 * @param target string selector the carousels selector
 * @return void
 */
function idtSlickCarouselExternalControls(target = '') {
    if(typeof jQuery !== 'undefined' && typeof jQuery.fn.slick !== 'undefined') {
        if(target && target !== '') {
            const controls = document.querySelectorAll(target);

            if(!controls.length) return;

            for(let control of controls) {
                const controlTarget = control.dataset.target;

                if(controlTarget && controlTarget !== '') {
                    const slickCarousel = jQuery(controlTarget);

                    if(slickCarousel) {
                        const leftControl = control.querySelector('.idt-custom-control-left');
                        const rightControl = control.querySelector('.idt-custom-control-right');

                        leftControl.addEventListener('click', (event) => {
                            event.preventDefault();
                            slickCarousel.slick('slickPrev');
                        });

                        rightControl.addEventListener('click', (event) => {
                            event.preventDefault();
                            slickCarousel.slick('slickNext');
                        });
                    }
                }
            }
        }
    }
}

/**
 * Glide carousel controls init handler
 * @param target string selector the carousels selector
 * @return void
 */
function idtGlideCarouselInit(target = '') {
    if(target && target !== '') {
        let carousels = document.querySelectorAll(target);

        if(!carousels.length) return;

        for(let carousel of carousels) {
            let configs = {};
            const carouselConfigs = carousel.dataset.glideConfigs;

            if(carouselConfigs) {
                try{
                    configs = JSON.parse(carouselConfigs);
                }catch(e) {
                    configs = {};
                }
            }

            const glideCarousels = new Glide(carousel, configs);

            glideCarousels.mount();
        }
    }
}

export {idtBootstrapCarouselExternalControls, idtSlickCarouselExternalControls, idtGlideCarouselInit, idtEmblaCarouselInit}