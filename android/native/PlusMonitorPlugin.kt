// Scaffold: Capacitor plugin bridging the pure-TS frontend
// (frontend/src/bridge.ts, window.Capacitor.Plugins.PlusMonitor) to the
// gomobile AAR built from mobile/monitor. Drop this file into the generated
// Android project at:
//   android/app/src/main/java/io/github/mortzamansory/plusservermonitor/
// and register it in MainActivity. Not compiled in this repo — no APK yet.
package io.github.mortzamansory.plusservermonitor

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import monitor.Monitor
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

@CapacitorPlugin(name = "PlusMonitor")
class PlusMonitorPlugin : Plugin() {
    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var monitor: Monitor

    override fun load() {
        val dataDir: File = context.filesDir // app-private; known_hosts.json lives here
        monitor = Monitor.new_(dataDir.absolutePath)
        monitor.setLogListener { line ->
            val event = JSObject()
            event.put("line", line)
            notifyListeners("terminal", event)
        }
    }

    private fun stateFile(): File = File(context.filesDir, "state.json")

    private fun runJson(call: PluginCall, block: () -> String) {
        // SSH blocks; never run it on the UI thread.
        executor.execute {
            try {
                call.resolve(JSObject.fromJSONObject(JSONObject(block())))
            } catch (e: Exception) {
                call.reject(e.message ?: "error")
            }
        }
    }

    @PluginMethod
    fun connect(call: PluginCall) = runJson(call) {
        monitor.connect(
            call.getString("host") ?: "",
            call.getString("port") ?: "22",
            call.getString("user") ?: "",
            call.getString("password") ?: ""
        )
    }

    @PluginMethod
    fun checkNow(call: PluginCall) = runJson(call) { monitor.checkNow() }

    @PluginMethod
    fun services(call: PluginCall) = runJson(call) {
        monitor.services(call.getString("runtime") ?: "docker")
    }

    @PluginMethod
    fun serviceLogs(call: PluginCall) {
        executor.execute {
            val logs = monitor.serviceLogs(
                call.getString("runtime") ?: "docker",
                call.getString("name") ?: ""
            )
            val result = JSObject()
            result.put("logs", logs)
            call.resolve(result)
        }
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        executor.execute { monitor.disconnect() }
        call.resolve()
    }

    @PluginMethod
    fun loadState(call: PluginCall) {
        val result = JSObject()
        result.put("state", if (stateFile().exists()) stateFile().readText() else "{}")
        call.resolve(result)
    }

    @PluginMethod
    fun saveState(call: PluginCall) {
        // Password is never stored: strip it even if the frontend sends it.
        val state = JSONObject(call.getString("state") ?: "{}")
        state.remove("password")
        stateFile().writeText(state.toString())
        call.resolve()
    }

    @PluginMethod
    fun version(call: PluginCall) {
        val result = JSObject()
        result.put("version", monitor.version())
        call.resolve(result)
    }
}
