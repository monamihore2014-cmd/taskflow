// A trailing debounce with cancellation for immediate filter changes.
export function debounce(callback, delay = 200) {
    let timer;
    function run(...args) {
        clearTimeout(timer);
        timer = setTimeout(() => callback(...args), delay);
    }
    run.cancel = () => clearTimeout(timer);
    return run;
}
